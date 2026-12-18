import { Types } from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';
import { authorizeRoles } from '@/lib/auth';
import Bill from '@/models/Bill';
import { connectDB } from '@/lib/mongodb';
import {
  isValidPatientPhoneNumber,
  normalizePatientPhoneNumber,
} from '@/lib/patient-intake';
import {
  sendWhatsAppDocument,
  WhatsAppApiError,
} from '@/lib/whatsapp';

const maxBillPdfBytes = 10 * 1024 * 1024;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await authorizeRoles(['doctor', 'receptionist']);
    if (auth.response) return auth.response;

    const { id } = await params;
    if (!Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Invalid bill ID' }, { status: 400 });
    }

    const formData = await req.formData();
    const recipient = formData.get('recipientPhoneNumber');
    const pdfFile = formData.get('file');
    if (typeof recipient !== 'string') {
      return NextResponse.json({ error: 'Enter the WhatsApp recipient number.' }, { status: 400 });
    }
    if (!(pdfFile instanceof File) || pdfFile.type !== 'application/pdf') {
      return NextResponse.json({ error: 'A PDF copy of the issued bill is required.' }, { status: 400 });
    }
    if (pdfFile.size < 5 || pdfFile.size > maxBillPdfBytes) {
      return NextResponse.json({ error: 'The bill PDF is empty or too large to send.' }, { status: 400 });
    }

    const phoneNumber = normalizePatientPhoneNumber(recipient);
    if (!isValidPatientPhoneNumber(phoneNumber)) {
      return NextResponse.json(
        { error: 'Enter a valid 10-digit WhatsApp number, optionally with the +91 country code.' },
        { status: 400 }
      );
    }

    const fileBytes = new Uint8Array(await pdfFile.arrayBuffer());
    if (new TextDecoder().decode(fileBytes.slice(0, 5)) !== '%PDF-') {
      return NextResponse.json({ error: 'The bill file is not a valid PDF.' }, { status: 400 });
    }

    await connectDB();
    const bill = await Bill.findById(id).lean();
    if (!bill) {
      return NextResponse.json({ error: 'Issued bill not found.' }, { status: 404 });
    }

    const filename = `bill-${bill.invoiceNumber.replace(/[^A-Za-z0-9._-]/g, '-')}.pdf`;

    await sendWhatsAppDocument(
      `91${phoneNumber}`,
      filename,
      new Blob([fileBytes], { type: 'application/pdf' })
    );

    return NextResponse.json({ status: 'sent' });
  } catch (error) {
    if (error instanceof WhatsAppApiError) {
      console.error('WhatsApp bill delivery failed:', {
        kind: error.kind,
        status: error.status,
        code: error.code,
      });
      if (error.kind === 'not_configured') {
        return NextResponse.json(
          { error: 'WhatsApp sending is temporarily unavailable. Please try again later.' },
          { status: 503 }
        );
      }
      if (error.kind === 'authentication') {
        return NextResponse.json(
          { error: 'WhatsApp authentication failed. Ask the administrator to replace WHATSAPP_TOKEN with a valid WhatsApp Cloud API access token, then try again.' },
          { status: 503 }
        );
      }
      if (error.kind === 'recipient_unavailable') {
        return NextResponse.json(
          { error: 'WhatsApp could not deliver to this number. Check that the number is registered on WhatsApp.' },
          { status: 422 }
        );
      }
      if (error.kind === 'conversation_window') {
        return NextResponse.json(
          { error: 'WhatsApp could not send this bill because the conversation window has expired. Ask the recipient to message the clinic first, then try again.' },
          { status: 409 }
        );
      }
      if (error.kind === 'api_version') {
        return NextResponse.json(
          { error: 'WhatsApp sending needs an updated API version. Ask your administrator to update the WhatsApp API configuration.' },
          { status: 502 }
        );
      }
      return NextResponse.json(
        { error: 'WhatsApp could not send this bill right now. Please try again later.' },
        { status: 502 }
      );
    }
    console.error('POST /api/bills/[id]/whatsapp error:', error);
    return NextResponse.json(
      { error: 'Could not send this bill on WhatsApp. Please try again.' },
      { status: 500 }
    );
  }
}
