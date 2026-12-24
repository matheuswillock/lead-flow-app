import { expect, test } from "@playwright/test";
import { runResponsiveChecks } from "../../../../support/responsive";

const token = "e2ePublicMeetingOpaqueToken0000000000000000";
const meeting = {
  leadName: "Ana Souza",
  meetingTitle: "Conversa inicial",
  meetingDate: "2026-12-19T15:00:00.000Z",
  meetingType: "online",
  expiresAt: "2026-12-19T23:00:00.000Z",
  availableAt: "2026-12-19T14:55:00.000Z",
  timezone: "America/Sao_Paulo",
  joinAllowed: false,
  meetingLink: "https://meet.example.com/room",
  calendarEventUrl: "https://calendar.google.com/calendar/event?eid=test",
  canRespondToRsvp: false,
  rsvpStatus: null,
  isPreSchedule: false,
};

test("public meeting page respects the server join gate and fits mobile", async ({ page }) => {
  await page.route(`**/api/q/public-schedules/${token}`, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ isValid: true, result: meeting, errorMessages: [] }),
    }),
  );

  await page.goto(`/meet/${token}/ana-souza`);

  await expect(page.getByText("Ana Souza, seu diagnóstico com nosso Especialista").first()).toBeVisible();
  await expect(page.getByText("Conversa inicial")).toBeVisible();
  await expect(
    page.locator("#meeting-calendar-card").getByRole("button", { name: "Participar da reunião" }),
  ).toBeDisabled();
  await expect(page.getByRole("link", { name: "Ver evento no Google Calendar" })).toHaveAttribute(
    "href",
    meeting.calendarEventUrl,
  );
  await runResponsiveChecks(page);
});

test("individual invitee can record an RSVP", async ({ page }) => {
  let rsvpStatus: "yes" | "maybe" | "no" | null = null;
  await page.route(`**/api/q/public-schedules/${token}`, async (route) => {
    if (route.request().method() === "POST") {
      await route.fulfill({
        status: 202,
        contentType: "application/json",
        body: JSON.stringify({ isValid: true, result: { recorded: true }, errorMessages: [] }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
      isValid: true,
      result: { ...meeting, canRespondToRsvp: true, rsvpStatus },
      errorMessages: [],
      }),
    });
  });
  await page.route(`**/api/q/public-schedules/${token}/rsvp`, async (route) => {
    rsvpStatus = route.request().postDataJSON().response;
    await route.fulfill({
      status: 202,
      contentType: "application/json",
      body: JSON.stringify({ isValid: true, result: { recorded: true }, errorMessages: [] }),
    });
  });

  await page.goto(`/meet/${token}/ana-souza`);
  await page.getByRole("button", { name: "Sim, estarei" }).click();
  await expect(page.getByText("Resposta registrada: sim, estarei.")).toBeVisible();
  await runResponsiveChecks(page);
});

test("public meeting page enables entry only when backend authorizes it", async ({ page }) => {
  await page.route(`**/api/q/public-schedules/${token}`, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        isValid: true,
        result: { ...meeting, joinAllowed: true },
        errorMessages: [],
      }),
    }),
  );

  await page.goto(`/meet/${token}/ana-souza`);
  await expect(
    page.locator("#meeting-calendar-card").getByRole("link", { name: "Participar da reunião" }),
  ).toHaveAttribute(
    "href",
    meeting.meetingLink,
  );
});
