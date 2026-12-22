import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { authorizeRoles } from '@/lib/auth';
import Bill from '@/models/Bill';
import Appointment from '@/models/Appointments';
import Medicine from '@/models/Medicine';
import { connectDB } from '@/lib/mongodb';
import { getPatientPreviousDueAmount } from '@/lib/billing';
import { normalizePatientPhoneNumber } from '@/lib/patient-intake';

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
    const data = body && typeof body === 'object' && !Array.isArray(body)
      ? body as Record<string, unknown>
      : null;
    if (!data || typeof data.appointmentId !== 'string' ||
      !Types.ObjectId.isValid(data.appointmentId) ||
      typeof data.amount !== 'number' ||
      !Number.isFinite(data.amount) || data.amount < 0 ||
      Math.abs(data.amount * 100 - Math.round(data.amount * 100)) > 1e-8) {
      return NextResponse.json(
        { error: 'A valid appointment ID and fee with up to two decimal places are required' },
        { status: 400 }
      );
    }
    const consultationDiscountPercent = data.consultationDiscountPercent === undefined
      ? 0
      : data.consultationDiscountPercent;
    const paidAmount = data.paidAmount === undefined ? 0 : data.paidAmount;
    if (typeof consultationDiscountPercent !== 'number' ||
      !Number.isFinite(consultationDiscountPercent) ||
      consultationDiscountPercent < 0 || consultationDiscountPercent > 100 ||
      Math.abs(consultationDiscountPercent * 100 -
        Math.round(consultationDiscountPercent * 100)) > 1e-8) {
      return NextResponse.json(
        { error: 'Consultation fee discount must be a percentage from 0 to 100 with up to two decimal places.' },
        { status: 400 }
      );
    }
    if (typeof paidAmount !== 'number' || !Number.isFinite(paidAmount) || paidAmount < 0 ||
      Math.abs(paidAmount * 100 - Math.round(paidAmount * 100)) > 1e-8) {
      return NextResponse.json(
        { error: 'Amount paid must be a non-negative amount with up to two decimal places.' },
        { status: 400 }
      );
    }

    const appointmentId = new Types.ObjectId(data.appointmentId);
    const existingBill = await Bill.findOne({ appointmentId }).lean();
    if (existingBill) return NextResponse.json(existingBill);

    const appointment = await Appointment.findOne({
      _id: appointmentId,
      status: 'Completed',
      appointmentDeletedAt: null,
    }).lean();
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

    const patientCode = appointment.patientCode?.trim() ?? '';
    const phoneNumber = normalizePatientPhoneNumber(appointment.phoneNumber);
    const previousBillConditions: Record<string, unknown>[] = [];
    if (patientCode) {
      previousBillConditions.push({ 'patient.patientCode': patientCode });
    }
    if (phoneNumber) {
      previousBillConditions.push({
        'patient.phoneNumber': { $in: [phoneNumber, `91${phoneNumber}`, `+91${phoneNumber}`] },
        $or: [
          { 'patient.patientCode': { $exists: false } },
          { 'patient.patientCode': null },
          { 'patient.patientCode': '' },
        ],
      });
    }
    const previousBills = previousBillConditions.length
      ? await Bill.find({
          appointmentId: { $ne: appointmentId },
          $or: previousBillConditions,
        })
          .select('amount dueAmount paidAmount patient.patientCode patient.phoneNumber')
          .lean()
      : [];
    const previousDueAmount = getPatientPreviousDueAmount(previousBills, {
      patientCode,
      phoneNumber,
    });

    const medicines = await Medicine.find({ patientId: appointmentId })
      .sort({ createdAt: 1 })
      .lean();
    const medicineSubtotal = medicines.reduce((total, medicine) =>
      total + (medicine.source === 'inventory' ? medicine.lineTotal ?? 0 : 0), 0);
    const consultationFee = data.amount;
    const subtotal = Number((consultationFee + medicineSubtotal).toFixed(2));
    const consultationDiscountAmount = Number(
      (consultationFee * consultationDiscountPercent / 100).toFixed(2)
    );
    const totalAmount = Number((subtotal - consultationDiscountAmount).toFixed(2));
    if (paidAmount > totalAmount) {
      return NextResponse.json(
        { error: 'Amount paid cannot exceed the discounted bill total.' },
        { status: 400 }
      );
    }
    const dueAmount = Number((totalAmount - paidAmount).toFixed(2));
    const updatedAppointment = await Appointment.findOneAndUpdate(
      { _id: appointmentId, status: 'Completed', appointmentDeletedAt: null },
      { $set: { price: data.amount } },
      { returnDocument: 'after', runValidators: true }
    ).lean();
    if (!updatedAppointment) {
      return NextResponse.json(
        { error: 'This appointment is no longer available for billing.' },
        { status: 409 }
      );
    }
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
      previousDueAmount,
      consultationFee,
      consultationDiscountPercent,
      consultationDiscountAmount,
      paidAmount,
      dueAmount,
      paymentHistory: paidAmount > 0 ? [{ amount: paidAmount, receivedAt: issuedAt }] : [],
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
        discountPercent: medicine.discountPercent ?? 0,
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
