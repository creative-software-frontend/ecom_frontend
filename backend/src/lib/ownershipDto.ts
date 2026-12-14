/** Structural row type — satisfied by Prisma's ShopOwnership and test mocks. */
export type OwnershipRow = {
  id: number;
  shopId: number;
  status: string;
  profilePhotoKey: string | null;
  nidFrontKey: string | null;
  nidBackKey: string | null;
  fullName: string | null;
  nidNumber: string | null;
  dateOfBirth: string | null;
  fatherOrHusbandName: string | null;
  motherName: string | null;
  address: string | null;
  adminNote: string | null;
  submittedById: number | null;
  submittedAt: Date | null;
  reviewedById: number | null;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type OwnershipShopSummary = {
  id: number;
  name: string;
  slug: string;
  mobile: string | null;
};

function documentUrl(base: string, key: string | null): string | null {
  return key === null ? null : `${base}/${key}`;
}

function baseShape(row: OwnershipRow | null, shopId: number, base: string) {
  return {
    id: row?.id ?? null,
    shopId,
    status: row?.status ?? "unverified",
    // Keys are exposed as authenticated document URLs, never public paths.
    profilePhotoKey: documentUrl(base, row?.profilePhotoKey ?? null),
    nidFrontKey: documentUrl(base, row?.nidFrontKey ?? null),
    nidBackKey: documentUrl(base, row?.nidBackKey ?? null),
    profilePhotoUrl: documentUrl(base, row?.profilePhotoKey ?? null),
    nidFrontUrl: documentUrl(base, row?.nidFrontKey ?? null),
    nidBackUrl: documentUrl(base, row?.nidBackKey ?? null),
    profilePhotoFileKey: row?.profilePhotoKey ?? null,
    nidFrontFileKey: row?.nidFrontKey ?? null,
    nidBackFileKey: row?.nidBackKey ?? null,
    fullName: row?.fullName ?? null,
    nidNumber: row?.nidNumber ?? null,
    dateOfBirth: row?.dateOfBirth ?? null,
    fatherOrHusbandName: row?.fatherOrHusbandName ?? null,
    motherName: row?.motherName ?? null,
    address: row?.address ?? null,
    adminNote: row?.adminNote ?? null,
    submittedById: row?.submittedById ?? null,
    submittedAt: row?.submittedAt ?? null,
    reviewedById: row?.reviewedById ?? null,
    reviewedAt: row?.reviewedAt ?? null,
    createdAt: row?.createdAt ?? null,
    updatedAt: row?.updatedAt ?? null,
  };
}

export function serializeOwnershipForShop(
  row: OwnershipRow | null,
  shopId: number,
) {
  return baseShape(row, shopId, "/api/shop/ownership/documents");
}

export function serializeOwnershipForSuper(
  row: OwnershipRow | null,
  shop: OwnershipShopSummary,
) {
  return {
    ...baseShape(
      row,
      shop.id,
      `/api/admin/super/ownership/${shop.id}/documents`,
    ),
    shop: {
      id: shop.id,
      name: shop.name,
      slug: shop.slug,
      mobile: shop.mobile ?? null,
    },
  };
}
