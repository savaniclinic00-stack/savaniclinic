import { Types } from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Appointment from '@/models/Appointments';
import Medicine from '@/models/Medicine';
import Bill from '@/models/Bill';
import InventoryItem from '@/models/InventoryItem';
import { authorizeRoles } from '@/lib/auth';
import { returnInventoryStock, takeInventoryStock } from '@/lib/inventory-stock';
import { calculateQuantityToDispense, isPositiveFiniteNumber } from '@/lib/medicine-prescription';

type RouteContext = { params: Promise<{ id: string; medicineId: string }> };

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  try {
    const auth = await authorizeRoles(['doctor', 'receptionist']);
    if (auth.response) return auth.response;
    const { id, medicineId } = await params;
    if (!Types.ObjectId.isValid(id) || !Types.ObjectId.isValid(medicineId)) {
      return NextResponse.json({ error: 'Invalid patient or medicine ID' }, { status: 400 });
    }

    await connectDB();
    const patient = await Appointment.findById(id).select('_id queueStatus').lean();
    if (!patient || (auth.user.role === 'doctor' &&
      (patient.queueStatus === 'reception' || patient.queueStatus === 'waiting'))) {
      return NextResponse.json({ error: 'Patient not found' }, { status: 404 });
    }
    if (await Bill.exists({ appointmentId: patient._id })) {
      return NextResponse.json(
        { error: 'Medicines cannot be changed after this appointment has been billed.' },
        { status: 409 }
      );
    }

    const existing = await Medicine.findOne({ _id: medicineId, patientId: patient._id }).lean();
    if (!existing) {
      return NextResponse.json({ error: 'Medicine not found for this patient' }, { status: 404 });
    }

    const body: unknown = await req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Invalid medicine details' }, { status: 400 });
    }

    const data = body as Record<string, unknown>;
    const source = data.source === undefined ? 'other' : data.source;
    if (source !== 'inventory' && source !== 'other') {
      return NextResponse.json({ error: 'Choose Our inventory or Other.' }, { status: 400 });
    }
    if (!isPositiveFiniteNumber(data.dosage) ||
      !isPositiveFiniteNumber(data.frequency) ||
      !isPositiveFiniteNumber(data.duration)) {
      return NextResponse.json(
        { error: 'Dosage, frequency, and duration must be positive numbers.' },
        { status: 400 }
      );
    }
    const discountPercent = data.discountPercent === undefined
      ? existing.discountPercent ?? 0
      : data.discountPercent;
    if (typeof discountPercent !== 'number' || !Number.isFinite(discountPercent) ||
      discountPercent < 0 || discountPercent > 100 ||
      Math.abs(discountPercent * 100 - Math.round(discountPercent * 100)) > 1e-8) {
      return NextResponse.json(
        { error: 'Medicine discount must be a percentage from 0 to 100 with up to two decimal places.' },
        { status: 400 }
      );
    }

    const oldSource = existing.source ?? 'other';
    const oldInventoryItemId = existing.inventoryItemId?.toString() ?? '';
    const oldQuantity = existing.quantityToDispense ?? 0;
    let inventoryItemId: Types.ObjectId | null = null;
    let quantityToDispense: number | null = null;
    let inventoryUnit = '';
    let unitPrice = 0;
    let lineTotal = 0;
    let medicineName = typeof data.medicineName === 'string' ? data.medicineName.trim() : '';
    let inventoryAdded = 0;

    if (source === 'inventory') {
      const suggestedQuantity = calculateQuantityToDispense(
        data.dosage,
        data.frequency,
        data.duration
      );
      const requestedQuantity = data.quantityToDispense ?? suggestedQuantity;
      if (typeof data.inventoryItemId !== 'string' || !Types.ObjectId.isValid(data.inventoryItemId) ||
        typeof requestedQuantity !== 'number' || !Number.isInteger(requestedQuantity) ||
        requestedQuantity < 1) {
        return NextResponse.json(
          { error: 'Select an in-stock medicine and use a valid whole-number quantity to dispense.' },
          { status: 400 }
        );
      }

      const sameInventoryItem = oldSource === 'inventory' &&
        oldInventoryItemId === data.inventoryItemId;
      inventoryAdded = sameInventoryItem
        ? Math.max(0, requestedQuantity - oldQuantity)
        : requestedQuantity;

      let inventoryItem;
      if (inventoryAdded > 0) {
        const stockResult = await takeInventoryStock(data.inventoryItemId, inventoryAdded);
        if (!stockResult.item) {
          return NextResponse.json({ error: stockResult.error }, { status: stockResult.status });
        }
        inventoryItem = stockResult.item;
      } else {
        inventoryItem = await InventoryItem.findById(data.inventoryItemId);
        const today = new Date().toISOString().slice(0, 10);
        if (!inventoryItem || inventoryItem.category !== 'Medications') {
          return NextResponse.json(
            { error: 'The selected medicine is no longer available in inventory.' },
            { status: 404 }
          );
        }
        if (inventoryItem.expiryDate && inventoryItem.expiryDate < today) {
          return NextResponse.json(
            { error: 'This medicine has expired and cannot be dispensed.' },
            { status: 409 }
          );
        }
      }

      inventoryItemId = inventoryItem._id;
      quantityToDispense = requestedQuantity;
      inventoryUnit = inventoryItem.unit;
      unitPrice = sameInventoryItem && typeof existing.unitPrice === 'number'
        ? existing.unitPrice
        : inventoryItem.sellingPrice;
      lineTotal = Number((unitPrice * requestedQuantity * (1 - discountPercent / 100)).toFixed(2));
      medicineName = inventoryItem.name;
    } else if (!medicineName || medicineName.length > 120) {
      return NextResponse.json({ error: 'Medicine name is required.' }, { status: 400 });
    }

    let medicine;
    try {
      medicine = await Medicine.findOneAndUpdate(
        { _id: medicineId, patientId: patient._id },
        {
          medicineName,
          source,
          inventoryItemId,
          quantityToDispense,
          inventoryUnit,
          unitPrice,
          lineTotal,
          discountPercent,
          dosage: data.dosage,
          frequency: data.frequency,
          duration: data.duration,
          instructions: typeof data.instructions === 'string' ? data.instructions : '',
        },
        { returnDocument: 'after', runValidators: true }
      ).lean();
    } catch (saveError) {
      if (inventoryItemId && inventoryAdded > 0) {
        try {
          await returnInventoryStock(inventoryItemId, inventoryAdded);
        } catch (rollbackError) {
          console.error('PATCH patient medicine stock rollback error:', rollbackError);
        }
      }
      throw saveError;
    }

    if (!medicine) {
      if (inventoryItemId && inventoryAdded > 0) {
        await returnInventoryStock(inventoryItemId, inventoryAdded);
      }
      return NextResponse.json({ error: 'Medicine not found for this patient' }, { status: 404 });
    }

    if (oldSource === 'inventory' && oldInventoryItemId) {
      const stockToReturn = oldInventoryItemId === inventoryItemId?.toString()
        ? Math.max(0, oldQuantity - (quantityToDispense ?? 0))
        : oldQuantity;
      if (stockToReturn > 0) await returnInventoryStock(oldInventoryItemId, stockToReturn);
    }

    return NextResponse.json(medicine);
  } catch (error) {
    console.error('PATCH /api/appointments/[id]/medicines/[medicineId] error:', error);
    return NextResponse.json(
      { error: 'Failed to update patient medicine' },
      { status: 500 }
    );
  }
}

export async function DELETE(_req: NextRequest, { params }: RouteContext) {
  try {
    const auth = await authorizeRoles(['doctor', 'receptionist']);
    if (auth.response) return auth.response;
    const { id, medicineId } = await params;
    if (!Types.ObjectId.isValid(id) || !Types.ObjectId.isValid(medicineId)) {
      return NextResponse.json({ error: 'Invalid patient or medicine ID' }, { status: 400 });
    }

    await connectDB();
    const patient = await Appointment.findById(id).select('_id queueStatus').lean();
    if (!patient || (auth.user.role === 'doctor' &&
      (patient.queueStatus === 'reception' || patient.queueStatus === 'waiting'))) {
      return NextResponse.json({ error: 'Patient not found' }, { status: 404 });
    }

    if (await Bill.exists({ appointmentId: patient._id })) {
      return NextResponse.json(
        { error: 'Medicines cannot be changed after this appointment has been billed.' },
        { status: 409 }
      );
    }
    const medicine = await Medicine.findOneAndDelete({
      _id: medicineId,
      patientId: patient._id,
    });
    if (!medicine) {
      return NextResponse.json({ error: 'Medicine not found for this patient' }, { status: 404 });
    }
    if (medicine.source === 'inventory' && medicine.inventoryItemId && medicine.quantityToDispense) {
      await returnInventoryStock(medicine.inventoryItemId, medicine.quantityToDispense);
    }

    return NextResponse.json({ status: 'deleted' });
  } catch (error) {
    console.error('DELETE /api/appointments/[id]/medicines/[medicineId] error:', error);
    return NextResponse.json(
      { error: 'Failed to delete patient medicine' },
      { status: 500 }
    );
  }
}
