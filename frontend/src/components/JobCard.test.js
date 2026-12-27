import React, { act } from "react";
import { createRoot } from "react-dom/client";
import JobCard from "./JobCard";
import JobFormModal from "./JobFormModal";
import { I18nProvider } from "../lib/i18n";
import * as pdfRenderer from "../lib/pdfRenderer";
import * as documentsLib from "../lib/documents";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
if (typeof HTMLCanvasElement !== "undefined") {
  HTMLCanvasElement.prototype.getContext = () => ({
    fillStyle: "#ffffff",
    fillRect: () => {},
  });
}

jest.mock("../lib/pdfRenderer", () => ({
  getCachedThumbnail: jest.fn(),
  isImageFile: jest.fn(),
  isPdfFile: jest.fn(),
  renderPdfThumbnail: jest.fn(),
  loadPdfDocument: jest.fn(),
}));

jest.mock("../lib/documents", () => {
  const actual = jest.requireActual("../lib/documents");
  return {
    ...actual,
    getSignedDocumentUrl: jest.fn(),
    listJobDocuments: jest.fn(),
    setDocumentsPreviewEnabled: jest.fn(),
  };
});

beforeEach(() => {
  pdfRenderer.getCachedThumbnail.mockReturnValue(null);
  pdfRenderer.isImageFile.mockImplementation((name = "") => /\.(png|jpe?g|webp)$/i.test(name));
  pdfRenderer.isPdfFile.mockImplementation((name = "") => /\.pdf$/i.test(name));
  pdfRenderer.renderPdfThumbnail.mockResolvedValue("data:image/jpeg;base64,MOCK");
  pdfRenderer.loadPdfDocument.mockResolvedValue({
    numPages: 1,
    getPage: () =>
      Promise.resolve({
        getViewport: ({ scale }) => ({ width: 200 * scale, height: 280 * scale }),
        render: () => ({ promise: Promise.resolve() }),
        cleanup: () => {},
      }),
    destroy: () => Promise.resolve(),
  });

  documentsLib.getSignedDocumentUrl.mockResolvedValue("https://example.com/mock.pdf");
  documentsLib.listJobDocuments.mockResolvedValue([]);
  documentsLib.setDocumentsPreviewEnabled.mockImplementation((docs, enabled) =>
    Promise.resolve(
      docs.map((d) => ({
        ...d,
        document_type: documentsLib.formatDocumentType(d.document_type, enabled),
      }))
    )
  );
});

function renderTree(element) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(<I18nProvider>{element}</I18nProvider>);
  });
  return {
    container,
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
}

const sampleJob = {
  id: "job-1",
  job_name: "SSC CGL 2026",
  last_date: "2026-12-31",
  exam_date: "2027-02-15",
  apply_link: "https://ssc.gov.in",
  applied: false,
};

afterEach(() => {
  document.body.innerHTML = "";
});

describe("JobCard PDF preview toggle & NTA popup", () => {
  test("shows GetMaterial card thumbnail when preview is enabled and opens/closes NTA modal", async () => {
    const docs = [
      {
        id: "doc-1",
        job_id: "job-1",
        file_name: "ssc-notice.pdf",
        file_path: "job-1/ssc-notice.pdf",
        document_type: "notification",
      },
    ];

    const { container, unmount } = renderTree(<JobCard job={sampleJob} docs={docs} />);

    const thumbBtn = container.querySelector(".doc-thumb-card");
    expect(thumbBtn).not.toBeNull();
    expect(container.querySelector('[data-testid="job-doc-pill-job-1"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="job-doc-click-only-job-1"]')).toBeNull();

    await act(async () => {
      thumbBtn.click();
    });

    const modal = document.querySelector('[data-testid="nta-document-preview-modal"]');
    expect(modal).not.toBeNull();

    const closeX = document.querySelector('[data-testid="nta-preview-close-x"]');
    expect(closeX).not.toBeNull();

    await act(async () => {
      closeX.click();
    });

    expect(document.querySelector('[data-testid="nta-document-preview-modal"]')).toBeNull();
    unmount();
  });

  test("hides card thumbnail and uses click-to-view button when admin disables preview", async () => {
    const docs = [
      {
        id: "doc-2",
        job_id: "job-1",
        file_name: "ssc-notice.pdf",
        file_path: "job-1/ssc-notice.pdf",
        document_type: "notification:nopreview",
      },
    ];

    const { container, unmount } = renderTree(<JobCard job={sampleJob} admin docs={docs} />);

    expect(container.querySelector(".doc-thumb-card")).toBeNull();
    const clickOnlyBtn = container.querySelector('[data-testid="job-doc-click-only-job-1"]');
    expect(clickOnlyBtn).not.toBeNull();
    expect(clickOnlyBtn.textContent).toContain("View Notification PDF");

    const toggleCheckbox = container.querySelector(
      '[data-testid="admin-preview-toggle-job-1"] input[type="checkbox"]'
    );
    expect(toggleCheckbox).not.toBeNull();
    expect(toggleCheckbox.checked).toBe(false);

    await act(async () => {
      clickOnlyBtn.click();
    });

    expect(document.querySelector('[data-testid="nta-document-preview-modal"]')).not.toBeNull();
    unmount();
  });

  test("admin checkbox toggles preview back ON and restores card thumbnail", async () => {
    const docs = [
      {
        id: "doc-2",
        job_id: "job-1",
        file_name: "ssc-notice.pdf",
        file_path: "job-1/ssc-notice.pdf",
        document_type: "notification:nopreview",
      },
    ];

    const { container, unmount } = renderTree(<JobCard job={sampleJob} admin docs={docs} />);
    expect(container.querySelector(".doc-thumb-card")).toBeNull();

    const toggleCheckbox = container.querySelector(
      '[data-testid="admin-preview-toggle-job-1"] input[type="checkbox"]'
    );

    await act(async () => {
      toggleCheckbox.click();
    });

    expect(container.querySelector(".doc-thumb-card")).not.toBeNull();
    expect(container.querySelector('[data-testid="job-doc-click-only-job-1"]')).toBeNull();
    unmount();
  });
});

describe("JobFormModal preview toggle & Odia removal", () => {
  test("defaults Show PDF preview on card to checked and emits showPdfPreview=false when unchecked", async () => {
    const existingDocs = [
      {
        id: "doc-1",
        job_id: "job-1",
        file_name: "notice.pdf",
        file_path: "job-1/notice.pdf",
        document_type: "notification",
      },
    ];
    documentsLib.listJobDocuments.mockResolvedValue(existingDocs);

    const onSave = jest.fn(() => Promise.resolve());
    const { container, unmount } = renderTree(
      <JobFormModal
        open={true}
        onClose={() => {}}
        onSave={onSave}
        initial={{
          id: "job-1",
          job_name: "SSC CGL 2026",
          apply_link: "https://ssc.gov.in",
        }}
        existingDocs={existingDocs}
      />
    );

    await act(async () => {});

    const checkbox = container.querySelector(
      '[data-testid="job-form-preview-toggle"] input[type="checkbox"]'
    );
    expect(checkbox).not.toBeNull();
    expect(checkbox.checked).toBe(true);

    await act(async () => {
      checkbox.click();
    });
    expect(checkbox.checked).toBe(false);

    const saveBtn = container.querySelector('[data-testid="job-form-save"]');
    await act(async () => {
      saveBtn.click();
    });

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][1].showPdfPreview).toBe(false);
    unmount();
  });
});
