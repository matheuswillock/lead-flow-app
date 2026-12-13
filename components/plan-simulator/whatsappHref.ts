/** Link do WhatsApp com a mensagem pronta. Telefone com DDD ganha o 55; sem telefone, o usuário escolhe o contato. */
export function whatsappHref(phone: string | null | undefined, message: string): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  const normalized = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
  const base = normalized.length >= 12 ? `https://wa.me/${normalized}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(message)}`;
}
