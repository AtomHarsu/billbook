import type { Role } from "./types";

export type Permission =
  | "invoice.create"
  | "invoice.edit"
  | "invoice.cancel"
  | "bill.manage"
  | "payment.record"
  | "customer.manage"
  | "vendor.manage"
  | "reports.view"
  | "settings.business"
  | "settings.users"
  | "reminders.manage"
  | "inventory.manage"
  | "record.delete";

const MATRIX: Record<Role, Permission[]> = {
  admin: [
    "invoice.create", "invoice.edit", "invoice.cancel", "bill.manage",
    "payment.record", "customer.manage", "vendor.manage", "reports.view",
    "settings.business", "settings.users", "reminders.manage", "inventory.manage",
    "record.delete",
  ],
  accountant: [
    "invoice.create", "invoice.edit", "invoice.cancel", "bill.manage",
    "payment.record", "customer.manage", "vendor.manage", "reports.view",
    "reminders.manage", "inventory.manage",
  ],
  staff: ["invoice.create", "invoice.edit", "customer.manage"],
  viewer: ["reports.view"],
};

export function can(role: Role, permission: Permission): boolean {
  return MATRIX[role].includes(permission);
}

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Admin / Owner",
  accountant: "Accountant",
  staff: "Staff",
  viewer: "Viewer",
};

export const ROLE_DESC: Record<Role, string> = {
  admin: "Full access to everything: users, settings, and permanently deleting records.",
  accountant: "Invoices, bills, payments, customers, vendors, inventory and all reports. Cannot delete records or change settings.",
  staff: "Create invoices and manage customer records only.",
  viewer: "Read-only access to records and reports.",
};
