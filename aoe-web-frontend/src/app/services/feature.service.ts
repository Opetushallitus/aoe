import { Injectable } from '@angular/core'
import { HttpClient } from '@angular/common/http'
import { Observable, of } from 'rxjs'
import { catchError, map, shareReplay } from 'rxjs/operators'
import { z } from 'zod'
import { urls } from '@constants/urls'

const featuresSchema = z.object({ newMaterialForm: z.boolean() })

@Injectable({
  providedIn: 'root'
})
export class FeatureService {
  readonly newMaterialForm$: Observable<boolean>

  constructor(private http: HttpClient) {
    this.newMaterialForm$ = this.http.get<unknown>(`${urls.backendUrlV2}/features`).pipe(
      map((response) => featuresSchema.parse(response).newMaterialForm),
      catchError(() => of(false)),
      shareReplay(1)
    )
  }
}
