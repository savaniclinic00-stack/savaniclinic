import { Types } from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Appointment from '@/models/Appointments';
import Medicine from '@/models/Medicine';
import Bill from '@/models/Bill';
import type { IInventoryItem } from '@/models/InventoryItem';
import { authorizeRoles } from '@/lib/auth';
import { returnInventoryStock, takeInventoryStock } from '@/lib/inventory-stock';
import { calculateQuantityToDispense, isPositiveFiniteNumber } from '@/lib/medicine-prescription';

type RouteContext = { params: Promise<{ id: string }> };

async function findPatient(
  id: string,
  role: 'doctor' | 'receptionist',
  allowQueued = false
) {
  if (!Types.ObjectId.isValid(id)) return null;
  const patient = await Appointment.findById(id)
    .select('_id queueStatus phoneNumber createdAt preferredDate department')
    .lean();
  if (!patient || (!allowQueued && role === 'doctor' &&
    (patient.queueStatus === 'reception' || patient.queueStatus === 'waiting'))) return null;
  return patient;
}

export async function GET(req: NextRequest, { params }: RouteContext) {
  try {
    const auth = await authorizeRoles(['doctor', 'receptionist']);
    if (auth.response) return auth.response;
    const { id } = await params;
    await connectDB();
    const patient = await findPatient(id, auth.user.role, true);
    if (!patient) {
      return NextResponse.json({ error: 'Patient not found' }, { status: 404 });
    }

    const medicines = await Medicine.find({ patientId: patient._id })
      .sort({ createdAt: -1 })
      .lean();
    const currentMedicines = medicines.map(medicine => ({
      ...medicine,
      source: medicine.source ?? 'other',
      inventoryItemId: medicine.inventoryItemId?.toString() ?? '',
      quantityToDispense: medicine.quantityToDispense ?? null,
      inventoryUnit: medicine.inventoryUnit ?? '',
      unitPrice: medicine.unitPrice ?? 0,
      lineTotal: medicine.lineTotal ?? 0,
      discountPercent: medicine.discountPercent ?? 0,
    }));

    if (new URL(req.url).searchParams.get('includePrevious') !== 'true') {
      return NextResponse.json(currentMedicines);
    }

    const previousVisits = await Appointment.find({
      phoneNumber: patient.phoneNumber,
      _id: { $ne: patient._id },
      createdAt: { $lte: patient.createdAt },
    })
      .select('_id preferredDate department createdAt')
      .sort({ createdAt: -1 })
      .lean();
    const previousVisitById = new Map(
      previousVisits.map(visit => [visit._id.toString(), visit])
    );
    const previousMedicines = await Medicine.find({
      patientId: { $in: previousVisits.map(visit => visit._id) },
    })
      .sort({ createdAt: -1 })
      .limit(5)
      .lean();

    return NextResponse.json({
      currentMedicines,
      previousMedicines: previousMedicines.map(medicine => {
        const visit = previousVisitById.get(medicine.patientId.toString());
        return {
          ...medicine,
          source: medicine.source ?? 'other',
          inventoryItemId: medicine.inventoryItemId?.toString() ?? '',
          quantityToDispense: medicine.quantityToDispense ?? null,
          inventoryUnit: medicine.inventoryUnit ?? '',
          unitPrice: medicine.unitPrice ?? 0,
          lineTotal: medicine.lineTotal ?? 0,
          discountPercent: medicine.discountPercent ?? 0,
          visitDate: visit?.preferredDate || visit?.createdAt.toISOString() || '',
          department: visit?.department ?? '',
        };
      }),
    });
  } catch (error) {
    console.error('GET /api/appointments/[id]/medicines error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch patient medicines' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest, { params }: RouteContext) {
  try {
    const auth = await authorizeRoles(['doctor', 'receptionist']);
    if (auth.response) return auth.response;
    const { id } = await params;
    await connectDB();
    const patient = await findPatient(id, auth.user.role);
    if (!patient) {
      return NextResponse.json({ error: 'Patient not found' }, { status: 404 });
    }
    if (await Bill.exists({ appointmentId: patient._id })) {
      return NextResponse.json(
        { error: 'Medicines cannot be changed after this appointment has been billed.' },
        { status: 409 }
      );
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
    const discountPercent = data.discountPercent === undefined ? 0 : data.discountPercent;
    if (typeof discountPercent !== 'number' || !Number.isFinite(discountPercent) ||
      discountPercent < 0 || discountPercent > 100 ||
      Math.abs(discountPercent * 100 - Math.round(discountPercent * 100)) > 1e-8) {
      return NextResponse.json(
        { error: 'Medicine discount must be a percentage from 0 to 100 with up to two decimal places.' },
        { status: 400 }
      );
    }

    let inventoryItem: IInventoryItem | null = null;
    let inventoryItemId: Types.ObjectId | null = null;
    let quantityToDispense: number | null = null;
    let inventoryUnit = '';
    let unitPrice = 0;
    let lineTotal = 0;
    let medicineName = typeof data.medicineName === 'string' ? data.medicineName.trim() : '';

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

      const stockResult = await takeInventoryStock(data.inventoryItemId, requestedQuantity);
      if (!stockResult.item) {
        return NextResponse.json({ error: stockResult.error }, { status: stockResult.status });
      }
      inventoryItem = stockResult.item;
      inventoryItemId = inventoryItem._id;
      quantityToDispense = requestedQuantity;
      inventoryUnit = inventoryItem.unit;
      unitPrice = inventoryItem.sellingPrice;
      lineTotal = Number((unitPrice * quantityToDispense * (1 - discountPercent / 100)).toFixed(2));
      medicineName = inventoryItem.name;
    } else if (!medicineName || medicineName.length > 120) {
      return NextResponse.json({ error: 'Medicine name is required.' }, { status: 400 });
    }

    let medicine;
    try {
      medicine = await Medicine.create({
        patientId: patient._id,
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
      });
    } catch (saveError) {
      if (inventoryItemId && quantityToDispense) {
        try {
          await returnInventoryStock(inventoryItemId, quantityToDispense);
        } catch (rollbackError) {
          console.error('POST patient medicine stock rollback error:', rollbackError);
        }
      }
      throw saveError;
    }

    return NextResponse.json(medicine, { status: 201 });
  } catch (error) {
    console.error('POST /api/appointments/[id]/medicines error:', error);
    return NextResponse.json(
      { error: 'Failed to save patient medicine' },
      { status: 500 }
    );
  }
}
