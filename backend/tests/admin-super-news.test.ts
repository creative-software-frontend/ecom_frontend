import type { Request, Response } from "express";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  news: { create: vi.fn() },
};

const auditLogMock = vi.fn();

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));
vi.mock("../src/lib/auditLog.js", () => ({ logAudit: auditLogMock }));

const { superCreateNews } = await import(
  "../src/controllers/adminSuperNews.controller.js"
);

interface MockResponse {
  status: ReturnType<typeof vi.fn>;
  json: ReturnType<typeof vi.fn>;
}

function makeRes(): { res: Response; mock: MockResponse } {
  const mock: MockResponse = {
    status: vi.fn().mockImplementation(function (this: MockResponse) {
      return this;
    }),
    json: vi.fn().mockImplementation(function (this: MockResponse) {
      return this;
    }),
  };
  return { res: mock as unknown as Response, mock };
}

describe("Super admin news guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 cleanly when req.user is missing", async () => {
    const req = {
      body: {
        title: "Notice",
        category: "general",
        isPinned: false,
        status: "published",
      },
    } as unknown as Request;
    const { res, mock } = makeRes();

    await superCreateNews(req, res);

    expect(mock.status).toHaveBeenCalledWith(401);
    expect(mock.json).toHaveBeenCalledWith({
      success: false,
      message: "Unauthorized",
    });
    expect(prismaMock.news.create).not.toHaveBeenCalled();
    expect(auditLogMock).not.toHaveBeenCalled();
  });
});
