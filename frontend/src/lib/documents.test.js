import {
  formatDocumentType,
  getDocBaseType,
  isDocPreviewEnabled,
  parseDocumentType,
  pickFeaturedDocument,
} from "./documents";

describe("document preview flag helpers", () => {
  test("treats standard document types as preview enabled", () => {
    expect(parseDocumentType("notification")).toEqual({
      baseType: "notification",
      previewEnabled: true,
    });
    expect(parseDocumentType("admit_card")).toEqual({
      baseType: "admit_card",
      previewEnabled: true,
    });
    expect(isDocPreviewEnabled({ document_type: "admit_card" })).toBe(true);
  });

  test("parses :nopreview suffix as preview disabled while preserving base type", () => {
    expect(parseDocumentType("notification:nopreview")).toEqual({
      baseType: "notification",
      previewEnabled: false,
    });
    expect(getDocBaseType("admit_card:nopreview")).toBe("admit_card");
    expect(isDocPreviewEnabled({ document_type: "notification:nopreview" })).toBe(false);
  });

  test("round-trips formatDocumentType for both checked and unchecked states", () => {
    expect(formatDocumentType("notification", false)).toBe("notification:nopreview");
    expect(formatDocumentType("notification:nopreview", false)).toBe("notification:nopreview");
    expect(formatDocumentType("notification:nopreview", true)).toBe("notification");
    expect(formatDocumentType("admit_card", true)).toBe("admit_card");
  });

  test("pickFeaturedDocument prioritizes notification regardless of preview toggle", () => {
    const docs = [
      { id: "1", document_type: "admit_card" },
      { id: "2", document_type: "notification:nopreview" },
    ];
    expect(pickFeaturedDocument(docs)?.id).toBe("2");
  });
});
