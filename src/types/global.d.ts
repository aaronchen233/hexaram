declare global {
  interface TesseractWorker {
    recognize(
      image: unknown,
      options?: Record<string, unknown>,
      output?: Record<string, unknown>,
    ): Promise<{ data: { tsv?: string; text?: string } }>
    terminate?: () => Promise<void>
  }

  interface TesseractStatic {
    createWorker(
      langs?: string | string[],
      oem?: number,
      options?: Record<string, unknown>,
    ): Promise<TesseractWorker>
  }

  interface Window {
    Tesseract?: TesseractStatic
  }
}

export {}
