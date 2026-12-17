import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NEVER } from 'rxjs';
import { StorefrontCheckoutComponent } from './storefront-checkout.component';
import { STOREFRONT_CONFIG, STOREFRONT_CONFIGURACION } from './storefront.config';
import { StorefrontIdentidadService } from './storefront-identidad.service';

describe('QA-UI-04: texto de demostración en Tienda', () => {
  it('190: avisa que la demostración no genera un pedido ni un cobro', () => {
    TestBed.configureTestingModule({
      imports:[StorefrontCheckoutComponent],
      providers:[provideRouter([]),provideHttpClient(),provideHttpClientTesting(),
        {provide:STOREFRONT_CONFIG,useValue:{...STOREFRONT_CONFIGURACION,utilizarDatosBaseDatos:false}}]
    });
    vi.spyOn(TestBed.inject(StorefrontIdentidadService),'cargar').mockReturnValue(NEVER);
    const fixture=TestBed.createComponent(StorefrontCheckoutComponent);
    fixture.detectChanges();
    const host:HTMLElement=fixture.nativeElement;
    expect(fixture.componentInstance.utilizarDatosBaseDatos()).toBe(false);
    expect(host.querySelector('.demo-note')?.textContent?.trim()).toBe('Modo demostración: puedes probar todo el proceso de compra sin generar un pedido ni un cobro real.');
    TestBed.inject(HttpTestingController).verify();
  });
});
