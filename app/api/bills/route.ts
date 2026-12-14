import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { authorizeRoles } from '@/lib/auth';
import Bill from '@/models/Bill';
import Appointment from '@/models/Appointments';
import Medicine from '@/models/Medicine';
import { connectDB } from '@/lib/mongodb';

export async function GET() {
  try {
    const auth = await authorizeRoles(['doctor', 'receptionist']);
    if (auth.response) return auth.response;
    await connectDB();

    const bills = await Bill.find({}).sort({ issuedAt: -1 }).lean();
    return NextResponse.json(bills);
  } catch (error) {
    console.error('GET /api/bills error:', error);
    return NextResponse.json({ error: 'Failed to load bills' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authorizeRoles(['doctor', 'receptionist']);
    if (auth.response) return auth.response;
    await connectDB();

    const body: unknown = await req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body) ||
      !('appointmentId' in body) || typeof body.appointmentId !== 'string' ||
      !Types.ObjectId.isValid(body.appointmentId) ||
      !('amount' in body) || typeof body.amount !== 'number' ||
      !Number.isFinite(body.amount) || body.amount < 0 ||
      Math.abs(body.amount * 100 - Math.round(body.amount * 100)) > 1e-8) {
      return NextResponse.json(
        { error: 'A valid appointment ID and fee with up to two decimal places are required' },
        { status: 400 }
      );
    }

    const appointmentId = new Types.ObjectId(body.appointmentId);
    const existingBill = await Bill.findOne({ appointmentId }).lean();
    if (existingBill) return NextResponse.json(existingBill);

    const appointment = await Appointment.findOneAndUpdate(
      { _id: appointmentId, status: 'Completed', appointmentDeletedAt: null },
      { $set: { price: body.amount } },
      { returnDocument: 'after', runValidators: true }
    ).lean();
    if (!appointment) {
      const exists = await Appointment.exists({ _id: appointmentId });
      if (!exists) {
        return NextResponse.json({ error: 'Appointment not found' }, { status: 404 });
      }
      return NextResponse.json(
        { error: 'Bills can only be issued for completed active appointments' },
        { status: 409 }
      );
    }

    const medicines = await Medicine.find({ patientId: appointmentId })
      .sort({ createdAt: 1 })
      .lean();
    const medicineSubtotal = medicines.reduce((total, medicine) =>
      total + (medicine.source === 'inventory' ? medicine.lineTotal ?? 0 : 0), 0);
    const consultationFee = appointment.price ?? body.amount;
    const totalAmount = Number((consultationFee + medicineSubtotal).toFixed(2));
    const billId = new Types.ObjectId();
    const issuedAt = new Date();
    const datePart = issuedAt.toISOString().slice(0, 10).replace(/-/g, '');
    const invoiceNumber = `SC-${datePart}-${billId.toString().slice(-6).toUpperCase()}`;
    const bill = await Bill.create({
      _id: billId,
      appointmentId,
      invoiceNumber,
      issuedAt,
      amount: totalAmount,
      consultationFee,
      issuedBy: auth.user.username,
      patient: {
        patientName: appointment.patientName,
        phoneNumber: appointment.phoneNumber,
        patientCode: appointment.patientCode,
        patientType: appointment.patientType,
        sex: appointment.sex,
        age: appointment.age,
        department: appointment.department,
        assignedDoctor: appointment.assignedDoctor ?? '',
        preferredDate: appointment.preferredDate,
        preferredTime: appointment.preferredTime,
        bookingSource: appointment.bookingSource,
        symptoms: appointment.symptoms,
        history: appointment.history,
        knownCaseOf: appointment.knownCaseOf,
        sensitiveTo: appointment.sensitiveTo,
        pastPersonalHistory: appointment.pastPersonalHistory,
        remarks: appointment.remarks,
        temperature: appointment.temperature,
        bloodPressure: appointment.bloodPressure,
        weight: appointment.weight,
        rbs: appointment.rbs,
        spo2: appointment.spo2,
        investigationFindings: appointment.investigationFindings,
      },
      medicines: medicines.map(medicine => ({
        medicineName: medicine.medicineName,
        source: medicine.source ?? 'other',
        quantityToDispense: medicine.quantityToDispense ?? undefined,
        inventoryUnit: medicine.inventoryUnit ?? '',
        unitPrice: medicine.unitPrice ?? 0,
        lineTotal: medicine.lineTotal ?? 0,
        dosage: medicine.dosage,
        frequency: medicine.frequency,
        duration: medicine.duration,
        instructions: medicine.instructions,
      })),
    });

    return NextResponse.json(bill, { status: 201 });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      console.error('POST /api/bills duplicate invoice error:', error);
      return NextResponse.json(
        { error: 'A bill has already been issued for this appointment. Reload the billing page.' },
        { status: 409 }
      );
    }
    console.error('POST /api/bills error:', error);
    return NextResponse.json({ error: 'Failed to issue bill' }, { status: 500 });
  }
}
