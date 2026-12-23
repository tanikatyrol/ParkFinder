"use client";

import { ChevronRight, RefreshCw, Trash2, UserPlus } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useId, useState } from "react";
import { createUser, deleteUser, listUsers, renewOwnLogin, updateUser, type AdminUser } from "@/lib/admin";
import { formatDate, formatWhen } from "@/lib/format";
import { fieldClass, PasswordField } from "../auth/AuthScreen";
import { Screen, TopBar } from "../layout/Screen";
import { useParking } from "../providers/ParkingProvider";
import { Badge } from "../ui/Badge";
import { Button, buttonClass, iconButtonClass } from "../ui/Button";
import { cardClass } from "../ui/Card";
import { ConfirmSheet, Sheet } from "../ui/Sheet";
import { EmptyState, ErrorState, Spinner } from "../ui/States";
import { useToast } from "../ui/Toast";

const day = (iso: string) => formatDate(iso).replace(/^(Today|Yesterday)/, (word) => word.toLowerCase());

export function AdminView() {
  const { account } = useParking();
  const me = account.status === "signed-in" ? account.userId : null;
  const admin = account.status === "signed-in" && account.admin;
  const toast = useToast();
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [removing, setRemoving] = useState<AdminUser | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    () =>
      listUsers().then(
        (list) => {
          setUsers(list.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
          setError(null);
        },
        (problem: Error) => setError(problem.message),
      ),
    [],
  );

  useEffect(() => {
    if (admin) void load();
  }, [admin, load]);

  async function remove(user: AdminUser) {
    setBusy(true);
    try {
      await deleteUser(user.id);
      toast(`${user.email} deleted`);
    } catch (problem) {
      toast((problem as Error).message, "error");
    }
    await load();
    setBusy(false);
    setRemoving(null);
  }

  const header = (
    <TopBar
      title="Users"
      backHref="/settings"
      action={
        admin && (
          <button
            type="button"
            aria-label="Refresh"
            className={iconButtonClass}
            onClick={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          >
            <RefreshCw aria-hidden className={`size-5 ${refreshing ? "animate-spin" : ""}`} />
          </button>
        )
      }
    />
  );

  if (!admin) {
    return (
      <Screen header={header}>
        <EmptyState
          mood="confused"
          title="Admins only"
          action={
            <Link href="/settings" className={buttonClass("soft", "md", "w-full")}>
              Back to Settings
            </Link>
          }
        >
          This account can&apos;t manage users.
        </EmptyState>
      </Screen>
    );
  }

  if (!users) {
    return (
      <Screen header={header}>
        {error ? <ErrorState message={error} onRetry={() => void load()} /> : <Spinner label="Loading users…" />}
      </Screen>
    );
  }

  const counts = [
    ["Users", users.length],
    ["Admins", users.filter((u) => u.admin).length],
    ["Unconfirmed", users.filter((u) => !u.confirmed).length],
  ] as const;

  return (
    <Screen header={header}>
      <div className="space-y-4 pt-2">
        <FormError message={error} />
        <dl className="grid grid-cols-3 gap-2">
          {counts.map(([label, count]) => (
            <div key={label} className={`${cardClass} flex flex-col-reverse items-center px-2 py-3`}>
              <dt className="text-xs font-semibold text-text-secondary">{label}</dt>
              <dd className="text-2xl font-extrabold tabular-nums">{count}</dd>
            </div>
          ))}
        </dl>

        <Button variant="primary" size="lg" className="w-full" onClick={() => setAdding(true)}>
          <UserPlus aria-hidden className="size-5" />
          Add user
        </Button>

        <ul aria-label="Users" className="space-y-3">
          {users.map((user) => (
            <li key={user.id}>
              <button
                type="button"
                onClick={() => setEditing(user)}
                className={`${cardClass} group flex w-full items-center gap-3.5 p-3.5 text-left transition duration-200 hover:border-blue/40 hover:shadow-raised active:scale-[0.99]`}
              >
                <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-blue-light text-lg font-extrabold text-link uppercase">
                  {user.email.slice(0, 1)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold wrap-anywhere">{user.email}</span>
                  <span className="block text-sm text-text-secondary">Joined {day(user.createdAt)}</span>
                  <span className="block text-sm text-text-secondary">
                    {user.lastSignInAt ? `Last signed in ${formatWhen(user.lastSignInAt)}` : "Never signed in"}
                  </span>
                  {(user.id === me || user.admin || !user.confirmed) && (
                    <span className="mt-1.5 flex flex-wrap gap-1.5">
                      {user.id === me && <Badge tone="blue">You</Badge>}
                      {user.admin && <Badge tone="navy">Admin</Badge>}
                      {!user.confirmed && <Badge tone="warning">Unconfirmed</Badge>}
                    </span>
                  )}
                </span>
                <ChevronRight aria-hidden className="size-5 shrink-0 text-secondary transition group-hover:translate-x-0.5" />
              </button>
            </li>
          ))}
        </ul>
      </div>

      <Sheet open={adding} onClose={() => setAdding(false)} title="Add a user">
        <AddUser
          onDone={async (user) => {
            await load();
            setAdding(false);
            toast(`${user.email} added`);
          }}
        />
      </Sheet>

      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing?.id === me ? "Your account" : "Edit user"}>
        {editing && (
          <EditUser
            key={editing.id}
            user={editing}
            self={editing.id === me}
            onDone={async (message) => {
              await load();
              setEditing(null);
              toast(message);
            }}
            onDelete={() => {
              setRemoving(editing);
              setEditing(null);
            }}
          />
        )}
      </Sheet>

      <ConfirmSheet
        open={removing !== null}
        title="Delete this user?"
        message={`${removing?.email} will be deleted for good, with their saved spots, photos and cars. People sharing a car with them lose it, but keep their own spots. This can't be undone.`}
        confirmLabel="Delete user"
        busy={busy}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && void remove(removing)}
      />
    </Screen>
  );
}

/** A form whose problems show inside its sheet (a toast would be hidden behind it). */
function useSubmit(task: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (problem) {
      setError((problem as Error).message);
    }
    setBusy(false);
  }
  return { busy, error, submit };
}

function FormError({ message }: { message: string | null }) {
  return message ? (
    <p role="alert" className="rounded-2xl bg-error/10 px-4 py-3 text-sm text-error-ink ring-1 ring-error/30">
      {message}
    </p>
  ) : null;
}

function EmailField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-text-secondary">
        Email
      </label>
      <input
        id={id}
        type="email"
        required
        value={value}
        onChange={(event) => onChange(event.target.value)}
        // These are someone else's details: don't offer the admin's own.
        autoComplete="off"
        autoCapitalize="none"
        className={fieldClass}
      />
    </div>
  );
}

function AddUser({ onDone }: { onDone: (user: AdminUser) => Promise<void> }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { busy, error, submit } = useSubmit(async () => onDone(await createUser(email.trim(), password)));

  return (
    <form onSubmit={submit} className="space-y-4">
      <FormError message={error} />
      <EmailField value={email} onChange={setEmail} />
      <PasswordField label="Password (at least 6 characters)" value={password} onChange={setPassword} autoComplete="new-password" />
      <p className="text-sm text-text-secondary">
        They can sign in straight away. No email is sent, so give them these details yourself.
      </p>
      <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy}>
        Add user
      </Button>
    </form>
  );
}

function EditUser({
  user,
  self,
  onDone,
  onDelete,
}: {
  user: AdminUser;
  self: boolean;
  onDone: (message: string) => Promise<void>;
  onDelete: () => void;
}) {
  const [email, setEmail] = useState(user.email);
  const [password, setPassword] = useState("");
  const [admin, setAdmin] = useState(user.admin);
  const { busy, error, submit } = useSubmit(async () => {
    const address = email.trim().toLowerCase();
    const changes = {
      ...(address !== user.email.toLowerCase() && { email: address }),
      ...(password && { password }),
      ...(admin !== user.admin && { admin }),
    };
    if (!Object.keys(changes).length) return onDone("Nothing to change");
    await updateUser(user.id, changes);
    const renewed = !self || !(changes.email || changes.password) || (await renewOwnLogin(address, changes.password));
    await onDone(renewed ? "Changes saved" : "Saved. Sign in again with your new details.");
  });

  return (
    <form onSubmit={submit} className="space-y-4">
      <FormError message={error} />
      <EmailField value={email} onChange={setEmail} />
      <PasswordField label="New password (leave empty to keep it)" value={password} onChange={setPassword} autoComplete="new-password" optional />
      <label className="flex min-h-11 items-start gap-3">
        <input
          type="checkbox"
          checked={admin}
          disabled={self}
          onChange={(event) => setAdmin(event.target.checked)}
          className="mt-0.5 size-5 shrink-0 accent-primary"
        />
        <span>
          <span className="block font-bold">Admin</span>
          <span className="block text-sm text-text-secondary">
            {self ? "You can't remove your own admin rights." : "They can add, edit and delete accounts, including yours."}
          </span>
        </span>
      </label>
      {!user.confirmed && (
        <p className="text-sm text-text-secondary">
          They haven&apos;t confirmed their email. Setting a new email or password confirms the account for them.
        </p>
      )}
      <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy}>
        Save changes
      </Button>
      {self ? (
        <p className="text-center text-sm text-text-secondary">You can&apos;t delete your own account.</p>
      ) : (
        <Button variant="danger" size="lg" className="w-full" onClick={onDelete}>
          <Trash2 aria-hidden className="size-5" />
          Delete user
        </Button>
      )}
    </form>
  );
}
