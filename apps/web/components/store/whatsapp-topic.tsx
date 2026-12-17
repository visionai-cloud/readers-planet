import { WHATSAPP_TOPIC } from '@/lib/store';

/** Names what a WhatsApp question from this page is about (read by the floating button when pressed). */
export function WhatsAppTopic({ topic }: { topic: string }) {
  return <span hidden {...{ [WHATSAPP_TOPIC]: topic }} />;
}
