"use client";

import { NotificationsContainer } from "./features/container/NotificationsContainer";

export default function NotificationsPage() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 md:px-8">
      <NotificationsContainer />
    </div>
  );
}
