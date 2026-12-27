export type OwnershipStatus = "unverified" | "pending" | "verified" | "rejected"

export type ShopOwnershipRecord = {
  id: number | null
  shopId: number
  status: OwnershipStatus
  profilePhotoKey: string | null
  nidFrontKey: string | null
  nidBackKey: string | null
  profilePhotoUrl: string | null
  nidFrontUrl: string | null
  nidBackUrl: string | null
  profilePhotoFileKey: string | null
  nidFrontFileKey: string | null
  nidBackFileKey: string | null
  fullName: string | null
  nidNumber: string | null
  dateOfBirth: string | null
  fatherOrHusbandName: string | null
  motherName: string | null
  address: string | null
  adminNote: string | null
  submittedById: number | null
  submittedAt: string | null
  reviewedById: number | null
  reviewedAt: string | null
  createdAt: string | null
  updatedAt: string | null
}

export type SuperOwnershipShopSummary = {
  id: number
  name: string
  slug: string
  mobile: string | null
}

export type SuperOwnershipSubmission = ShopOwnershipRecord & {
  shop: SuperOwnershipShopSummary
}

export type SuperOwnershipCounts = {
  total: number
  pending: number
  verified: number
  rejected: number
}

export type SuperOwnershipListResponse = {
  items: SuperOwnershipSubmission[]
  counts: SuperOwnershipCounts
}

export type OwnershipUploadResponse = {
  key: string
  url: string
}

export type OwnershipNidExtractResponse = {
  fullName?: string
  nidNumber?: string
  dateOfBirth?: string
}

export type SubmitOwnershipInput = {
  profilePhotoKey: string
  nidFrontKey: string
  nidBackKey: string
  fullName: string
  nidNumber: string
  dateOfBirth: string
  fatherOrHusbandName?: string | null
  motherName?: string | null
  address: string
  confirmed: true
}
