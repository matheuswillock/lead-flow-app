import { describe, expect, it } from "bun:test";
import { STORAGE_BUCKETS } from "@/lib/supabase/storage";
import { conversationMediaPath } from "./anonymized-conversation";

const own = { teamId: "time-1", conversationId: "conversa-1" };
const signed = (path: string) =>
  `https://x.supabase.co/storage/v1/object/sign/${STORAGE_BUCKETS.WHATSAPP_MEDIA}/${path}?token=abc`;

describe("conversationMediaPath", () => {
  it("lê o caminho da mídia arquivada e da URL assinada, com caracteres codificados", () => {
    expect(conversationMediaPath({ ...own, mediaUrl: "storage:time-1/conversa-1/foto.jpg" })).toBe("time-1/conversa-1/foto.jpg");
    expect(conversationMediaPath({ ...own, mediaUrl: signed("time-1/conversa-1/meu%20rg.pdf") })).toBe("time-1/conversa-1/meu rg.pdf");
  });

  it.each([
    ["outro time", "storage:time-2/conversa-1/foto.jpg"],
    ["outra conversa", signed("time-1/conversa-2/foto.jpg")],
    ["conversa com o mesmo começo", "storage:time-1/conversa-10/foto.jpg"],
    ["subida de pasta", "storage:time-1/conversa-1/../conversa-2/foto.jpg"],
    ["subida de pasta codificada", signed("time-1/conversa-1/%2E%2E/conversa-2/foto.jpg")],
    ["endereço externo", "https://example.test/time-1/conversa-1/foto.jpg"],
    ["codificação inválida", signed("time-1/conversa-1/%E0%A4%A")],
  ])("recusa %s", (_label, mediaUrl) => {
    expect(conversationMediaPath({ ...own, mediaUrl })).toBeNull();
  });
});
