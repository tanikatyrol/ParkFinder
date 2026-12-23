// @vitest-environment jsdom
/** The admin dashboard, and what Settings shows an admin. */
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminView } from "@/components/views/AdminView";
import { SettingsView } from "@/components/views/SettingsView";
import type { AdminUser } from "@/lib/admin";

const app = vi.hoisted(() => ({
  admin: true,
  toast: vi.fn(),
  list: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  renew: vi.fn(),
}));

vi.mock("@/components/providers/ParkingProvider", () => ({
  useParking: () => ({
    mode: "cloud",
    account: { status: "signed-in", userId: "me", email: "boss@x.com", admin: app.admin },
    ready: true,
    me: "me",
    sync: null,
    pendingCount: 0,
    sessions: [],
    vehicles: [],
    favourites: [],
    sharing: null,
  }),
}));
vi.mock("@/lib/admin", () => ({
  listUsers: app.list,
  createUser: app.create,
  updateUser: app.update,
  deleteUser: app.remove,
  renewOwnLogin: app.renew,
}));
vi.mock("@/components/ui/Toast", () => ({ useToast: () => app.toast }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));

const user = (id: string, email: string, more: Partial<AdminUser> = {}): AdminUser => ({
  id,
  email,
  admin: false,
  confirmed: true,
  createdAt: "2026-12-01T08:00:00Z",
  lastSignInAt: null,
  ...more,
});

beforeAll(() => {
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});

beforeEach(() => {
  app.admin = true;
  app.list.mockImplementation(async () => [
    user("me", "boss@x.com", { admin: true }),
    user("amy", "amy@x.com", { createdAt: "2026-12-02T08:00:00Z" }),
  ]);
  app.create.mockImplementation(async (email: string) => user("new", email));
  app.update.mockImplementation(async (id: string) => user(id, "x@x.com"));
  app.remove.mockResolvedValue(undefined);
  app.renew.mockResolvedValue(true);
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

/** Opens someone's details from the list. */
async function open(email: string) {
  const list = await screen.findByRole("list", { name: "Users" });
  await userEvent.click(within(list).getByRole("button", { name: new RegExp(email) }));
  return within(screen.getByRole("dialog"));
}

describe("the dashboard", () => {
  it("is for admins only, and asks for nothing otherwise", () => {
    app.admin = false;
    render(<AdminView />);
    expect(screen.getByText("Admins only")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Add user" })).toBeNull();
    expect(app.list).not.toHaveBeenCalled();
  });

  it("lists everyone, newest first, and marks your own account", async () => {
    render(<AdminView />);
    const rows = within(await screen.findByRole("list", { name: "Users" })).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining("amy@x.com"),
      expect.stringContaining("boss@x.com"),
    ]);
    expect(rows[1].textContent).toContain("You");
    expect(rows[0].textContent).toContain("Never signed in");
  });

  it("deletes someone else only after you confirm", async () => {
    render(<AdminView />);
    const sheet = await open("amy@x.com");
    await userEvent.click(sheet.getByRole("button", { name: "Delete user" }));
    expect(app.remove).not.toHaveBeenCalled();
    const confirm = within(screen.getByRole("dialog"));
    expect(confirm.getByText(/amy@x.com will be deleted for good/)).toBeTruthy();
    await userEvent.click(confirm.getByRole("button", { name: "Delete user" }));
    await waitFor(() => expect(app.toast).toHaveBeenCalledWith("amy@x.com deleted"));
    expect(app.remove).toHaveBeenCalledExactlyOnceWith("amy");
    expect(app.list).toHaveBeenCalledTimes(2);
  });

  it("gives no way to delete your own account", async () => {
    render(<AdminView />);
    const sheet = await open("boss@x.com");
    expect(sheet.queryByRole("button", { name: /delete/i })).toBeNull();
    expect(sheet.getByText("You can't delete your own account.")).toBeTruthy();
  });

  it("offers no way to make someone else an admin", async () => {
    render(<AdminView />);
    const sheet = await open("amy@x.com");
    expect(sheet.queryByRole("checkbox")).toBeNull();
    expect(sheet.queryByText("Admin")).toBeNull();
  });

  it("sends only what you changed", async () => {
    render(<AdminView />);
    const sheet = await open("amy@x.com");
    await userEvent.clear(sheet.getByLabelText("Email"));
    await userEvent.type(sheet.getByLabelText("Email"), "amy@new.com");
    await userEvent.click(sheet.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(app.update).toHaveBeenCalledExactlyOnceWith("amy", { email: "amy@new.com" }));
    expect(app.renew).not.toHaveBeenCalled();
  });

  it("signs you back in after you change your own password", async () => {
    const order: string[] = [];
    app.renew.mockImplementation(async () => order.push("sign in") > 0);
    render(<AdminView />);
    const sheet = await open("boss@x.com");
    await userEvent.type(sheet.getByLabelText(/New password/), "brand-new");
    app.list.mockImplementation(async () => {
      order.push("list");
      return [user("me", "boss@x.com", { admin: true })];
    });
    await userEvent.click(sheet.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(app.toast).toHaveBeenCalledWith("Changes saved"));
    expect(app.update).toHaveBeenCalledWith("me", { password: "brand-new" });
    expect(app.renew).toHaveBeenCalledWith("boss@x.com", "brand-new");
    // The old login stopped working with the old password, so this order matters.
    expect(order).toEqual(["sign in", "list"]);
  });

  it("adds a user, showing the server's reason if it can't", async () => {
    app.create.mockRejectedValueOnce(new Error("An account with this email already exists."));
    render(<AdminView />);
    await userEvent.click(await screen.findByRole("button", { name: "Add user" }));
    const sheet = within(screen.getByRole("dialog"));
    await userEvent.type(sheet.getByLabelText("Email"), "ben@x.com");
    await userEvent.type(sheet.getByLabelText(/^Password/), "secret1");
    await userEvent.click(sheet.getByRole("button", { name: "Add user" }));
    expect((await sheet.findByRole("alert")).textContent).toBe("An account with this email already exists.");
    await userEvent.click(sheet.getByRole("button", { name: "Add user" }));
    await waitFor(() => expect(app.toast).toHaveBeenCalledWith("ben@x.com added"));
    expect(app.create).toHaveBeenLastCalledWith("ben@x.com", "secret1");
  });
});

describe("Settings", () => {
  it("gives an admin the dashboard, and no way to delete their own account", () => {
    render(<SettingsView />);
    expect(screen.getByRole("link", { name: "Manage users" }).getAttribute("href")).toBe("/admin");
    expect(screen.queryByRole("button", { name: "Delete account" })).toBeNull();
  });

  it("keeps things as they were for everyone else", () => {
    app.admin = false;
    render(<SettingsView />);
    expect(screen.queryByRole("link", { name: "Manage users" })).toBeNull();
    expect(screen.getByRole("button", { name: "Delete account" })).toBeTruthy();
  });
});
