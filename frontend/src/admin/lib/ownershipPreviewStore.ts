import { useSyncExternalStore } from "react"

/* ================================================================
   Shop ownership verification — UI-only preview store.

   This is an in-memory, session-scoped data source shared by
   `/shop/ownership` and `/admin/ownership` so the whole KYC workflow
   can be exercised in a browser without touching the backend or DB.
   It will be replaced by real API queries once the UI is approved.
   ================================================================ */

export type OwnershipStatus = "unverified" | "pending" | "verified" | "rejected"

export type OwnershipSubmission = {
  id: number
  shopId: number
  shopName: string
  shopEmail: string
  status: OwnershipStatus
  profilePhotoUrl: string | null
  nidFrontUrl: string | null
  nidBackUrl: string | null
  fullName: string
  nidNumber: string
  dateOfBirth: string
  fatherOrHusbandName: string
  motherName: string
  address: string
  adminNote: string | null
  submittedAt: string | null
  reviewedAt: string | null
}

export type OwnershipShopIdentity = {
  id: number
  name: string
  email: string
}

export type OwnershipDetails = {
  fullName: string
  nidNumber: string
  dateOfBirth: string
  fatherOrHusbandName: string
  motherName: string
  address: string
}

export type OwnershipDocuments = {
  profilePhotoUrl: string | null
  nidFrontUrl: string | null
  nidBackUrl: string | null
}

/* ----------------------------------------------------------------
   Placeholder document artwork — inline SVG data URLs only.
   No external URLs, no network requests, no hex colors.
   ---------------------------------------------------------------- */

function sampleDocumentUrl(
  label: string,
  variant: "nid" | "photo"
): string {
  const body =
    variant === "photo"
      ? `
        <circle cx="320" cy="172" r="58" fill="silver" />
        <path d="M212 318c0-62 48-108 108-108s108 46 108 108" fill="gainsboro" />
      `
      : `
        <rect x="34" y="94" width="140" height="176" rx="8" fill="whitesmoke" stroke="gainsboro" stroke-width="2" />
        <circle cx="104" cy="156" r="30" fill="silver" />
        <path d="M60 252c0-32 20-56 44-56s44 24 44 56" fill="gainsboro" />
        <rect x="204" y="104" width="370" height="14" rx="7" fill="gainsboro" />
        <rect x="204" y="140" width="290" height="14" rx="7" fill="gainsboro" />
        <rect x="204" y="176" width="330" height="14" rx="7" fill="gainsboro" />
        <rect x="204" y="212" width="220" height="14" rx="7" fill="gainsboro" />
        <rect x="204" y="262" width="180" height="34" rx="6" fill="whitesmoke" stroke="silver" stroke-width="2" />
      `

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400" role="img" aria-label="${label}">
    <rect width="640" height="400" fill="white" />
    <rect x="10" y="10" width="620" height="380" rx="14" fill="none" stroke="gainsboro" stroke-width="2" />
    <rect x="10" y="10" width="620" height="58" rx="14" fill="whitesmoke" stroke="gainsboro" stroke-width="2" />
    <text x="320" y="47" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="20" font-weight="bold" fill="slategray">${label}</text>
    ${body}
    <text x="320" y="368" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="12" fill="silver">UI PREVIEW · SAMPLE DOCUMENT</text>
  </svg>`

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/* ----------------------------------------------------------------
   Seed records for the Super Admin queue preview.
   Shop IDs are intentionally high so the signed-in demo shop does
   not inherit a seeded status and starts at "unverified".
   ---------------------------------------------------------------- */

const SEED_SUBMISSIONS: OwnershipSubmission[] = [
  {
    id: 1,
    shopId: 9001,
    shopName: "Nokshi Bazar",
    shopEmail: "owner@nokshibazar.example",
    status: "pending",
    profilePhotoUrl: sampleDocumentUrl("OWNER PHOTO", "photo"),
    nidFrontUrl: sampleDocumentUrl("NID FRONT", "nid"),
    nidBackUrl: sampleDocumentUrl("NID BACK", "nid"),
    fullName: "Farhana Akter",
    nidNumber: "1992456712345",
    dateOfBirth: "1992-04-19",
    fatherOrHusbandName: "Md. Anwar Hossain",
    motherName: "Mst. Salma Begum",
    address: "House 27, Road 9, Dhanmondi, Dhaka 1209",
    adminNote: null,
    submittedAt: "2026-12-08T10:24:00.000Z",
    reviewedAt: null,
  },
  {
    id: 2,
    shopId: 9002,
    shopName: "Rongin Threads",
    shopEmail: "owner@ronginthreads.example",
    status: "verified",
    profilePhotoUrl: sampleDocumentUrl("OWNER PHOTO", "photo"),
    nidFrontUrl: sampleDocumentUrl("NID FRONT", "nid"),
    nidBackUrl: sampleDocumentUrl("NID BACK", "nid"),
    fullName: "Sabbir Ahmed",
    nidNumber: "1990123456",
    dateOfBirth: "1988-11-02",
    fatherOrHusbandName: "Abdul Mannan",
    motherName: "Rahima Khatun",
    address: "55 Elephant Road, Dhaka 1205",
    adminNote: "Documents matched the submitted shop owner profile.",
    submittedAt: "2026-11-28T09:05:00.000Z",
    reviewedAt: "2026-11-30T13:42:00.000Z",
  },
  {
    id: 3,
    shopId: 9003,
    shopName: "Shohor Mart",
    shopEmail: "owner@shohormart.example",
    status: "rejected",
    profilePhotoUrl: sampleDocumentUrl("OWNER PHOTO", "photo"),
    nidFrontUrl: sampleDocumentUrl("NID FRONT", "nid"),
    nidBackUrl: sampleDocumentUrl("NID BACK", "nid"),
    fullName: "Tasnim Jahan",
    nidNumber: "19967891234567890",
    dateOfBirth: "1996-07-12",
    fatherOrHusbandName: "Mizanur Rahman",
    motherName: "Nasrin Sultana",
    address: "Block C, Bashundhara R/A, Dhaka 1229",
    adminNote:
      "NID back side is blurred and unreadable. Please upload a clear photo and resubmit.",
    submittedAt: "2026-12-01T15:18:00.000Z",
    reviewedAt: "2026-12-02T08:30:00.000Z",
  },
]

/* ----------------------------------------------------------------
   Store internals
   ---------------------------------------------------------------- */

let submissions: OwnershipSubmission[] = SEED_SUBMISSIONS
let nextSubmissionId =
  SEED_SUBMISSIONS.reduce((maxId, item) => Math.max(maxId, item.id), 0) + 1

const listeners = new Set<() => void>()

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot(): OwnershipSubmission[] {
  return submissions
}

function collectBlobUrls(items: OwnershipSubmission[]): Set<string> {
  const urls = new Set<string>()
  for (const item of items) {
    for (const url of [
      item.profilePhotoUrl,
      item.nidFrontUrl,
      item.nidBackUrl,
    ]) {
      if (url?.startsWith("blob:")) urls.add(url)
    }
  }
  return urls
}

/**
 * Publishes the next snapshot and revokes object URLs the store no
 * longer references, so previews still shown elsewhere stay valid.
 */
function commit(next: OwnershipSubmission[]): void {
  const previousUrls = collectBlobUrls(submissions)
  const nextUrls = collectBlobUrls(next)

  for (const url of previousUrls) {
    if (!nextUrls.has(url)) URL.revokeObjectURL(url)
  }

  submissions = next
  for (const listener of listeners) listener()
}

/** True while the store still references this blob URL — never revoke it. */
export function isStoreOwnedUrl(url: string): boolean {
  return collectBlobUrls(submissions).has(url)
}

/* ----------------------------------------------------------------
   Actions
   ---------------------------------------------------------------- */

export function submitForShop(
  shop: OwnershipShopIdentity,
  details: OwnershipDetails,
  documents: OwnershipDocuments
): OwnershipSubmission {
  const now = new Date().toISOString()
  const existing = submissions.find((item) => item.shopId === shop.id)

  const record: OwnershipSubmission = {
    id: existing?.id ?? nextSubmissionId++,
    shopId: shop.id,
    shopName: shop.name,
    shopEmail: shop.email,
    status: "pending",
    profilePhotoUrl: documents.profilePhotoUrl,
    nidFrontUrl: documents.nidFrontUrl,
    nidBackUrl: documents.nidBackUrl,
    fullName: details.fullName.trim(),
    nidNumber: details.nidNumber.trim(),
    dateOfBirth: details.dateOfBirth,
    fatherOrHusbandName: details.fatherOrHusbandName.trim(),
    motherName: details.motherName.trim(),
    address: details.address.trim(),
    adminNote: null,
    submittedAt: now,
    reviewedAt: null,
  }

  commit(
    existing
      ? submissions.map((item) => (item.id === existing.id ? record : item))
      : [record, ...submissions]
  )

  return record
}

/** Returns an existing submission to "unverified" without clearing it. */
export function withdrawForShop(shopId: number): void {
  const existing = submissions.find((item) => item.shopId === shopId)
  if (!existing) return

  commit(
    submissions.map((item) =>
      item.id === existing.id
        ? {
            ...item,
            status: "unverified",
            adminNote: null,
            submittedAt: null,
            reviewedAt: null,
          }
        : item
    )
  )
}

export function approveRequest(id: number, note?: string): void {
  const existing = submissions.find((item) => item.id === id)
  if (!existing) return

  commit(
    submissions.map((item) =>
      item.id === id
        ? {
            ...item,
            status: "verified",
            adminNote: note?.trim() ? note.trim() : null,
            reviewedAt: new Date().toISOString(),
          }
        : item
    )
  )
}

export function rejectRequest(id: number, reason: string): void {
  const trimmedReason = reason.trim()
  if (!trimmedReason) return

  const existing = submissions.find((item) => item.id === id)
  if (!existing) return

  commit(
    submissions.map((item) =>
      item.id === id
        ? {
            ...item,
            status: "rejected",
            adminNote: trimmedReason,
            reviewedAt: new Date().toISOString(),
          }
        : item
    )
  )
}

/** Clears the shop's demo record back to a pristine "unverified" state. */
export function resetShopDemoStatus(shopId: number): void {
  const existing = submissions.find((item) => item.shopId === shopId)
  if (!existing) return

  commit(
    submissions.map((item) =>
      item.id === existing.id
        ? {
            ...item,
            status: "unverified",
            profilePhotoUrl: null,
            nidFrontUrl: null,
            nidBackUrl: null,
            fullName: "",
            nidNumber: "",
            dateOfBirth: "",
            fatherOrHusbandName: "",
            motherName: "",
            address: "",
            adminNote: null,
            submittedAt: null,
            reviewedAt: null,
          }
        : item
    )
  )
}

/* ----------------------------------------------------------------
   React binding
   ---------------------------------------------------------------- */

export function useOwnershipPreviewStore() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)

  return {
    submissions: snapshot,
    submitForShop,
    withdrawForShop,
    approveRequest,
    rejectRequest,
    resetShopDemoStatus,
  }
}
