declare module 'pdf-parse' {
  interface PdfInfo {
    [key: string]: unknown;
  }
  interface PdfData {
    text: string;
    numpages: number;
    info: PdfInfo;
  }
  function pdfParse(buffer: Buffer): Promise<PdfData>;
  export default pdfParse;
}
