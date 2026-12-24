import { Directive, computed, effect, input, signal } from '@angular/core';

export function publicGalleryImages(images: readonly (string | null | undefined)[]): string[] {
  return [...new Set(images.map(item => typeof item === 'string' ? item.trim() : '').filter(value => {
    if (!value || /[\x00-\x20\x7f\\]/.test(value)) return false;
    if (/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(value)) return true;
    if (/^\/(?!\/)[^\\]*$/.test(value)) return true;
    try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password; }
    catch { return false; }
  }))];
}

@Directive({ selector: '[appStorefrontGallery]', exportAs: 'storefrontGallery', standalone: true })
export class StorefrontGalleryStateDirective {
  readonly galleryImages = input<readonly (string | null | undefined)[]>([]);
  readonly galleryIdentity = input('');
  readonly paused = signal(false);
  readonly restart = signal(0);
  private readonly failed = signal<ReadonlySet<string>>(new Set());
  private readonly selected = signal('');
  readonly valid = computed(() => publicGalleryImages(this.galleryImages()).filter(url => !this.failed().has(url)));
  readonly index = computed(() => Math.max(0, this.valid().indexOf(this.selected())));
  readonly current = computed(() => this.valid()[this.index()] || '');

  constructor() {
    let previous = '';
    effect(() => {
      const signature = JSON.stringify([this.galleryIdentity(), publicGalleryImages(this.galleryImages())]);
      if (previous === signature) return;
      previous = signature;
      this.selected.set('');
      this.failed.set(new Set());
      this.restart.update(n => n + 1);
    });
  }

  reject(url: string): void {
    const images = this.valid();
    const i = images.indexOf(url);
    if (i < 0) return;
    const next = images[(i + 1) % images.length];
    if (url === this.current()) this.selected.set(next === url ? '' : next);
    this.failed.update(old => new Set([...old, url]));
    this.restart.update(n => n + 1);
  }

  move(direction: number): void {
    const images = this.valid();
    if (images.length < 2) return;
    this.selected.set(images[(this.index() + direction + images.length) % images.length]);
  }

  manual(direction: number): void { this.move(direction); this.restart.update(n => n + 1); }
  toggle(): void { this.paused.update(value => !value); this.restart.update(n => n + 1); }
}
