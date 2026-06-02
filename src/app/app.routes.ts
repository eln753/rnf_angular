import { Routes } from '@angular/router';
import { FormulairePageComponent } from './formulaire-page.component';

export const routes: Routes = [
  { path: '', redirectTo: 'formulaire', pathMatch: 'full' },
  { path: 'formulaire', component: FormulairePageComponent },
];
