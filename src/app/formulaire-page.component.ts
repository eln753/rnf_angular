import { Component, ElementRef, OnDestroy, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { PdfExtractionService } from './pdf-extraction.service';
import { ChangeDetectorRef } from '@angular/core';
import { NgZone } from '@angular/core';
import { ImageCropperComponent, ImageCroppedEvent } from 'ngx-image-cropper';

const PROVINCES_RDC = [
  'Kinshasa',
  'Kongo-Central',
  'Kwango',
  'Kwilu',
  'Mai-Ndombe',
  'Tshuapa',
  'Mongala',
  'Nord-Ubangi',
  'Sud-Ubangi',
  'Équateur',
  'Tshopo',
  'Bas-Uélé',
  'Haut-Uélé',
  'Ituri',
  'Haut-Lomami',
  'Lualaba',
  'Haut-Katanga',
  'Tanganyika',
  'Maniema',
  'Sud-Kivu',
  'Nord-Kivu',
  'Kasaï',
  'Kasaï-Central',
  'Kasaï-Oriental',
  'Lomami',
];

const METIERS_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'];

@Component({
  selector: 'app-formulaire-page',
  standalone: true,
  imports: [CommonModule, FormsModule, ImageCropperComponent],
  templateUrl: './formulaire-page.component.html',
  styleUrls: ['./formulaire-page.component.css'],
})
export class FormulairePageComponent implements OnDestroy {
  public provinces = PROVINCES_RDC;
  public metiersLabels = METIERS_LABELS;
  public metiers = Array(METIERS_LABELS.length).fill('');

  public fichePdfName: string | null = null;
  public selectedPdfFile: File | null = null;
  public selectedEtablissement: string | null = null;
  public selectedPhoto = false;
  public selectedSignature = false;
  @ViewChild('pdfInput') private pdfInput?: ElementRef<HTMLInputElement>;
  public pdfUrl: SafeResourceUrl | null = null;
  private pdfBlobUrl: string | null = null;
  public isLoading = false;
  public isSubmitting = false;
  public isProcessingCrop = false;
  public pdfImageBase64: string | null = null;
  public cropDialogOpen = false;
  public cropMode: 'photo' | 'signature' | null = null;
  public croppedImageBase64: string | null = null;
  public cropResultPhoto: string | null = null;
  public cropResultSignature: string | null = null;
  public errorMessagePdf: string | null = null;

  public identifiant = '';
  public nom = '';
  public postnom = '';
  public prenom = '';
  public sexe: 'Masculin' | 'Féminin' | null = null;
  public lieuNaissance = ''; 
  public dateNaissance = '';
  public adresse = '';
  public ville = '';
  public territoire = '';
  public province = '';
  public contact = '';
  public filiere = '';
  public specialite = '';
  public experience = '';
  public lieuExercice = '';
  public lieuStage = '';
  public qualification = '';
  public etablissements = ['Collège A', 'Centre de Formation B', 'Institut C'];

  constructor(
    private readonly sanitizer: DomSanitizer,
    private readonly pdfExtractionService: PdfExtractionService,
    private readonly cdr: ChangeDetectorRef,
    private readonly zone: NgZone,
  ) {}


  public onAddPdf(): void {
    this.errorMessagePdf = null;
    this.pdfInput?.nativeElement.click();
  }

  public async onPdfSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.item(0);

    if (!file) {
      return;
    }

    if (file.type !== 'application/pdf') {
      this.errorMessagePdf = 'Veuillez sélectionner un fichier PDF.';
      input.value = '';
      return;
    }

    this.fichePdfName = file.name;
    this.selectedPdfFile = file;
    this.errorMessagePdf = null;
    this.revokePdfUrl();
    const blobUrl = URL.createObjectURL(file);
    this.pdfBlobUrl = blobUrl;
    this.pdfUrl = this.sanitizer.bypassSecurityTrustResourceUrl(blobUrl);
    // Ensure view updates (some operations occur outside Angular zone)
    this.zone.run(() => this.cdr.detectChanges());

    await this.preparePdfImage(1);
  }

  private revokePdfUrl(): void {
    if (this.pdfBlobUrl) {
      URL.revokeObjectURL(this.pdfBlobUrl);
      this.pdfBlobUrl = null;
    }
  }

  private async preparePdfImage(pageNumber: number): Promise<void> {
    if (!this.selectedPdfFile) {
      return;
    }

    this.isLoading = true;
    this.errorMessagePdf = null;

    try {
      const img = await this.renderPdfToImage(this.selectedPdfFile, pageNumber);
      this.zone.run(() => {
        this.pdfImageBase64 = img;
        this.cdr.detectChanges();
      });
    } catch (error) {
      console.error('Erreur de rendu PDF vers image:', error);
      this.zone.run(() => {
        this.errorMessagePdf = 'Impossible de générer l\'image du PDF pour le rognage.';
        this.pdfImageBase64 = null;
        this.cdr.detectChanges();
      });
    } finally {
      this.zone.run(() => {
        this.isLoading = false;
        this.cdr.detectChanges();
      });
    }
  }

  private async renderPdfToImage(file: File, pageNumber: number): Promise<string> {
    if (typeof window === 'undefined') {
      throw new Error('Le rendu PDF est possible uniquement côté client.');
    }

    const arrayBuffer = await file.arrayBuffer();
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
    const pdfjsLib = await import('pdfjs-dist/build/pdf.mjs');
    // Configure workerSrc so PDF.js can spawn its web worker.
    try {
      if ((pdfjsLib as any).GlobalWorkerOptions) {
        (pdfjsLib as any).GlobalWorkerOptions.workerSrc = 'https://unpkg.com/pdfjs-dist@6.0.227/build/pdf.worker.min.mjs';
      }
    } catch (error) {
      console.error('GlobalWorkerOptions:', error);
    }
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;
    const pageIndex = Math.max(1, pageNumber);
    const actualPageNumber = Math.min(pageIndex, pdf.numPages);
    const page = await pdf.getPage(actualPageNumber);
    const viewport = page.getViewport({ scale: 2 });

    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Impossible de créer le contexte canvas.');
    }

    canvas.width = viewport.width;
    canvas.height = viewport.height;

    await page.render({ canvasContext: context, viewport }).promise;
    const dataUrl = canvas.toDataURL('image/png');
    return dataUrl;
  }

  public async onFillFromPdf(): Promise<void> {
    if (!this.selectedPdfFile) {
      this.errorMessagePdf = 'Aucun PDF sélectionné.';
      return;
    }

    this.isLoading = true;
    this.errorMessagePdf = null;

    try {
      const extracted = await this.pdfExtractionService.extractFromPdf(this.selectedPdfFile);
      console.log('Données extraites du PDF:', extracted);
      if (!extracted) {
        this.errorMessagePdf = 'Impossible d\'extraire les données du PDF.';
        return;
      }

      this.zone.run(() => {
        this.fillFormFromExtractedData(extracted);
        this.cdr.detectChanges();
      });

    } catch (error) {
      console.error('Erreur onFillFromPdf:', error);
      this.errorMessagePdf = 'Erreur lors de l\'extraction du PDF.';
    } finally {
      this.isLoading = false;
    }
  }

  public async onCropPhoto(): Promise<void> {
    if (!this.selectedPdfFile) {
      this.errorMessagePdf = 'Ajoutez d’abord le PDF pour rogner la photo.';
      return;
    }

    this.cropMode = 'photo';
    this.croppedImageBase64 = null;
    this.cropDialogOpen = true;
    this.zone.run(() => this.cdr.detectChanges());

    await this.preparePdfImage(1);
    if (!this.pdfImageBase64) {
      this.cropDialogOpen = false;
      this.cropMode = null;
      return;
    }
  }

  public async onCropSignature(): Promise<void> {
    if (!this.selectedPdfFile) {
      this.errorMessagePdf = 'Ajoutez d’abord le PDF pour rogner la signature.';
      return;
    }

    this.cropMode = 'signature';
    this.croppedImageBase64 = null;
    this.cropDialogOpen = true;
    this.zone.run(() => this.cdr.detectChanges());

    await this.preparePdfImage(2);
    if (!this.pdfImageBase64) {
      this.cropDialogOpen = false;
      this.cropMode = null;
      return;
    }
  }

  public onCancelCrop(): void {
    this.cropDialogOpen = false;
    this.cropMode = null;
    this.croppedImageBase64 = null;
  }

  public onImageCropped(event: ImageCroppedEvent): void {
    this.croppedImageBase64 = event.base64 ?? null;
    this.cdr.detectChanges();
  }

  public onCropImageLoadFailed(): void {
    this.errorMessagePdf = 'Impossible de charger l’image pour le rognage.';
  }

  public onApplyCrop(): void {
    if (!this.croppedImageBase64 || !this.cropMode) {
      return;
    }

    if (this.cropMode === 'photo') {
      this.cropResultPhoto = this.croppedImageBase64;
      this.selectedPhoto = true;
    } else {
      this.cropResultSignature = this.croppedImageBase64;
      this.selectedSignature = true;
    }

    this.cropDialogOpen = false;
    this.cropMode = null;
   
    this.croppedImageBase64 = null;
  }

  public onAddEtablissement(): void {
    this.etablissements = [...this.etablissements, 'Nouvel établissement'];
  }

  public onRefreshEtablissements(): void {
    this.isLoading = true;
    setTimeout(() => {
      this.isLoading = false;
    }, 500);
  }

  public onReset(): void {
    this.identifiant = '';
    this.nom = '';
    this.postnom = '';
    this.prenom = '';
    this.sexe = null;
    this.lieuNaissance = '';
    this.dateNaissance = '';
    this.adresse = '';
    this.ville = '';
    this.territoire = '';
    this.province = '';
    this.contact = '';
    this.filiere = '';
    this.specialite = '';
    this.experience = '';
    this.lieuExercice = '';
    this.lieuStage = '';
    this.qualification = '';
    this.metiers = Array(METIERS_LABELS.length).fill('');
    this.fichePdfName = null;
    this.selectedPdfFile = null;
    this.selectedEtablissement = null;
    this.selectedPhoto = false;
    this.selectedSignature = false;
    this.cropDialogOpen = false;
    this.cropMode = null;
    this.pdfImageBase64 = null;
    this.croppedImageBase64 = null;
    this.cropResultPhoto = null;
    this.cropResultSignature = null;
    this.errorMessagePdf = null;
    this.revokePdfUrl();
    this.pdfUrl = null;
  }

  private fillFormFromExtractedData(data: Record<string, unknown>): void {
    console.log('fillFormFromExtractedData', data);
    const text = (value: unknown): string =>
      value == null ? '' : String(value).trim();

    // Section I - Identité
    // this.identifiant = text(data['identifiant']);
    this.nom = text(data['nom']);
    this.postnom = text(data['postnom']);
    this.prenom = text(data['prenom']);
    
    const rawSexe = text(data['sexe']);
    this.sexe = this.normalizeSex(rawSexe);

    this.lieuNaissance = text(data['lieuNaissance']);
    
    // Convertir la date du format DD/MM/YYYY au format YYYY-MM-DD pour les inputs HTML
    const rawDate = text(data['dateNaissance']);
    this.dateNaissance = this.convertDateFormat(rawDate);
    
    this.adresse = text(data['adresse']);
    this.ville = text(data['ville']);
    this.territoire = text(data['territoire']);
    
    // Normaliser la province : "KONGO-CENTRALE" → "Kongo-Central"
    const rawProvince = text(data['province']);
    const normalizedProvince = this.normalizeProvince(rawProvince);
    this.province = normalizedProvince || rawProvince;
    
    this.contact = text(data['contact']);

    // Section II - Informations professionnelles
    this.filiere = text(data['filiere']);
    this.specialite = text(data['specialiteMetier']);
    this.experience = text(data['experienceProfessionnelleAns']);
    this.lieuExercice = text(data['lieuExerciceProfessionnel']);
    this.lieuStage = text(data['lieuStage']);
    this.qualification = text(data['qualificationProfessionnelle']);

    // Section III - Métiers ou spécialités à former
    const metiersRaw = data['metiersOuSpecialitesAFormer'];
    let metiersList: string[] = [];

    if (typeof metiersRaw === 'string') {
      metiersList = metiersRaw
        .split(/[,;\n]+/)
        .map((item) => item.trim())
        .filter((item) => item.length > 0);
    } else if (Array.isArray(metiersRaw)) {
      metiersList = metiersRaw
        .map((item) => text(item))
        .filter((item) => item.length > 0);
    }

    for (let i = 0; i < this.metiers.length; i += 1) {
      this.metiers[i] = metiersList[i] ?? '';
    }

    // Section IV - Établissement
    const etab = text(data['nomEtablissement']);
    if (etab) {
      // Ajouter l'établissement à la liste s'il n'existe pas
      if (!this.etablissements.includes(etab)) {
        this.etablissements = [...this.etablissements, etab];
      }
      this.selectedEtablissement = etab;
    }

    console.log('Formulaire rempli avec succès');
  }

  private convertDateFormat(dateStr: string): string {
    if (!dateStr) return '';
    
    // Si la date est au format DD/MM/YYYY, la convertir en YYYY-MM-DD
    const parts = dateStr.split('/');
    if (parts.length === 3) {
      const [day, month, year] = parts;
      return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    }
    
    // Sinon, retourner telle quelle (si elle est déjà en YYYY-MM-DD)
    return dateStr;
  }

  private normalizeProvince(apiProvince: string): string | undefined {
    if (!apiProvince) return undefined;
    
    const normalized = apiProvince.toLowerCase().replace('centrale', 'central');
    return this.provinces.find((p) => p.toLowerCase() === normalized);
  }

  private normalizeSex(rawSexe: unknown): 'Masculin' | 'Féminin' | null {
    if (!rawSexe) return null;
    const value = String(rawSexe).trim().toLowerCase();
    if (value.startsWith('f')) return 'Féminin';
    if (value.startsWith('m')) return 'Masculin';
    return null;
  }

  public onSubmit(): void {
    this.isSubmitting = true;

    // Trigger client-side downloads for cropped images instead of sending to server
    if (this.cropResultSignature) {
      const filename = `signature-${Date.now()}.png`;
      this.downloadDataUrl(this.cropResultSignature, filename);
      console.log('Téléchargement de la signature déclenché :', filename);
    }

    if (this.cropResultPhoto) {
      const filename = `photo-${Date.now()}.png`;
      this.downloadDataUrl(this.cropResultPhoto, filename);
      console.log('Téléchargement de la photo déclenché :', filename);
    }

    setTimeout(() => {
      this.isSubmitting = false;
      this.cdr.detectChanges();
      window.alert('Enregistrement simulé effectué.');
    }, 600);
  }

  private downloadDataUrl(dataUrl: string, filename: string): void {
    try {
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = filename;
      // Some browsers require the link to be in the document
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error('Erreur téléchargement:', err);
      this.zone.run(() => {
        this.errorMessagePdf = 'Erreur lors du téléchargement du fichier.';
        this.cdr.detectChanges();
      });
    }
  }

  public ngOnDestroy(): void {
    this.revokePdfUrl();
  }
}
