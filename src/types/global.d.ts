declare global {
  /** 构建时注入：Vercel 等静态托管环境下没有本地更新接口 */
  const __STATIC_DEPLOY__: boolean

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
