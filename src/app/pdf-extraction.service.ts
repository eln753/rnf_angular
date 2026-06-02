import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class PdfExtractionService {
  private readonly apiUrl = 'http://localhost:8080/extract-pdf';

  constructor(private readonly http: HttpClient) {}

  public async extractFromPdf(file: File): Promise<Record<string, unknown> | null> {
    const formData = new FormData();
    formData.append('file', file);

    try {
      const responseText = await firstValueFrom(
        this.http.post(this.apiUrl, formData, {
          responseType: 'text',
        }),
      );

      const cleaned = this.cleanJsonResponse(responseText);
      const parsed = JSON.parse(cleaned) as Record<string, unknown>;
      console.log('PDF extraction API JSON:', parsed);
      return parsed;
    } catch (error) {
      console.error('Erreur extractFromPdf:', error);
      return null;
    }
  }

  private cleanJsonResponse(body: string): string {
    let cleaned = body.trim();

    if (cleaned.length > 0 && cleaned.charCodeAt(0) === 0xFEFF) {
      cleaned = cleaned.substring(1);
    }

    const jsonStart = cleaned.indexOf('{');
    const jsonEnd = cleaned.lastIndexOf('}');

    if (jsonStart >= 0 && jsonEnd > jsonStart) {
      cleaned = cleaned.substring(jsonStart, jsonEnd + 1);
    }

    return cleaned;
  }
}
