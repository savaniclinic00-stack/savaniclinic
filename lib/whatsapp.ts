const WHATSAPP_TOKEN = process.env.WHATSAPP_TOKEN;
const PHONE_NUMBER_ID =
  process.env.WHATSAPP_PHONE_NUMBER_ID ?? process.env.PHONE_NUMBER_ID;
const API_VERSION = process.env.WHATSAPP_API_VERSION || 'v27.0';

const GRAPH_URL = PHONE_NUMBER_ID
  ? `https://graph.facebook.com/${API_VERSION}/${PHONE_NUMBER_ID}/messages`
  : null;

export type WhatsAppApiErrorKind =
  | 'not_configured'
  | 'authentication'
  | 'recipient_unavailable'
  | 'conversation_window'
  | 'api_version'
  | 'provider';

export class WhatsAppApiError extends Error {
  constructor(
    readonly kind: WhatsAppApiErrorKind,
    readonly status?: number,
    readonly code?: number
  ) {
    super('WhatsApp request failed');
    this.name = 'WhatsAppApiError';
  }
}

async function readWhatsAppResponse(response: Response): Promise<unknown> {
  if (response.ok) return response.json();

  const body = await response.text();
  let code: number | undefined;
  try {
    const result: unknown = JSON.parse(body);
    if (
      result &&
      typeof result === 'object' &&
      'error' in result &&
      result.error &&
      typeof result.error === 'object' &&
      'code' in result.error &&
      typeof result.error.code === 'number'
    ) {
      code = result.error.code;
    }
  } catch {
    // Keep provider response bodies out of logs and return a safe error instead.
  }

  const kind: WhatsAppApiErrorKind =
    code === 190
      ? 'authentication'
      : code === 131026 || code === 131030
      ? 'recipient_unavailable'
      : code === 131047
        ? 'conversation_window'
        : code === 2635
          ? 'api_version'
          : 'provider';
  console.error('WhatsApp API error:', { status: response.status, code });
  throw new WhatsAppApiError(kind, response.status, code);
}

async function post(body: Record<string, unknown>) {
  if (!WHATSAPP_TOKEN || !GRAPH_URL) {
    throw new Error(
      'WhatsApp is not configured. Set WHATSAPP_TOKEN and PHONE_NUMBER_ID.'
    );
  }

  const res = await fetch(GRAPH_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${WHATSAPP_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ messaging_product: 'whatsapp', ...body }),
  });
  if (!res.ok) {
    console.error('WhatsApp API error:', await res.text());
  }
  return res;
}

export async function sendWhatsAppDocument(
  to: string,
  filename: string,
  document: Blob
) {
  if (!WHATSAPP_TOKEN || !PHONE_NUMBER_ID || !GRAPH_URL) {
    throw new WhatsAppApiError('not_configured');
  }

  const mediaForm = new FormData();
  mediaForm.set('messaging_product', 'whatsapp');
  mediaForm.set('type', 'application/pdf');
  mediaForm.set('file', document, filename);

  const mediaResponse = await fetch(
    `https://graph.facebook.com/${API_VERSION}/${PHONE_NUMBER_ID}/media`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}` },
      body: mediaForm,
    }
  );
  const mediaResult = await readWhatsAppResponse(mediaResponse);
  if (
    !mediaResult ||
    typeof mediaResult !== 'object' ||
    !('id' in mediaResult) ||
    typeof mediaResult.id !== 'string'
  ) {
    throw new WhatsAppApiError('provider');
  }

  const messageResponse = await fetch(GRAPH_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${WHATSAPP_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'document',
      document: {
        id: mediaResult.id,
        filename,
      },
    }),
  });
  await readWhatsAppResponse(messageResponse);
}

export function sendWhatsAppText(to: string, body: string) {
  return post({ to, type: 'text', text: { body } });
}

export function sendWhatsAppButtons(
  to: string,
  bodyText: string,
  buttons: { id: string; title: string }[]
) {
  // WhatsApp allows a max of 3 quick-reply buttons per message.
  return post({
    to,
    type: 'interactive',
    interactive: {
      type: 'button',
      body: { text: bodyText },
      action: {
        buttons: buttons.slice(0, 3).map((b) => ({
          type: 'reply',
          reply: { id: b.id, title: b.title.slice(0, 20) },
        })),
      },
    },
  });
}

export function sendWhatsAppList(
  to: string,
  bodyText: string,
  buttonLabel: string,
  rows: { id: string; title: string }[]
) {
  // Use a list message when there are more than 3 options (e.g. departments).
  return post({
    to,
    type: 'interactive',
    interactive: {
      type: 'list',
      body: { text: bodyText },
      action: {
        button: buttonLabel.slice(0, 20),
        sections: [
          {
            title: 'Options',
            rows: rows.map((r) => ({ id: r.id, title: r.title.slice(0, 24) })),
          },
        ],
      },
    },
  });
}

// Extracts a normalized {text, buttonId} from either a plain text message
// or an interactive button/list reply, so the webhook handler doesn't need
// to know which message type WhatsApp sent.
export function extractIncomingMessage(message: any): {
  text: string | null;
  replyId: string | null;
} {
  if (message?.type === 'text') {
    return { text: message.text?.body?.trim() ?? null, replyId: null };
  }
  if (message?.type === 'interactive') {
    const interactive = message.interactive;
    if (interactive?.type === 'button_reply') {
      return {
        text: interactive.button_reply?.title ?? null,
        replyId: interactive.button_reply?.id ?? null,
      };
    }
    if (interactive?.type === 'list_reply') {
      return {
        text: interactive.list_reply?.title ?? null,
        replyId: interactive.list_reply?.id ?? null,
      };
    }
  }
  return { text: null, replyId: null };
}
