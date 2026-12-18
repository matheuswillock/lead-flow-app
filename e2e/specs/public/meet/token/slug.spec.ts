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

  await expect(page.getByText("Olá, Ana Souza")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Conversa inicial" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Entrar na reunião" })).toBeDisabled();
  await expect(page.getByRole("link", { name: "Ver evento no Google Calendar" })).toHaveAttribute(
    "href",
    meeting.calendarEventUrl,
  );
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
  await expect(page.getByRole("link", { name: "Entrar na reunião" })).toHaveAttribute(
    "href",
    meeting.meetingLink,
  );
});
