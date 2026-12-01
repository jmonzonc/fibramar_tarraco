'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

export function ContactForm() {
  const t = useTranslations('contact.form');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [status, setStatus] = useState<'idle' | 'success' | 'error'>('idle');

  const [mailHref, setMailHref] = useState<string | null>(null);

  /** Builds the request as text and hands it to WhatsApp (primary) or email, so no lead depends on a backend. */
  const buildBody = (form: HTMLFormElement) => {
    const f = new FormData(form);
    const v = (k: string) => String(f.get(k) ?? '').trim();
    const line = (label: string, value: string) => (value ? `${label}: ${value}` : '');
    return [
      t('waIntro'),
      '',
      line(t('name'), v('name')),
      line(t('phone'), v('phone')),
      line(t('email'), v('email')),
      line(t('service'), v('service') ? t(`serviceOptions.${v('service')}`) : ''),
      line(t('boatType'), v('boatType')),
      line(t('boatLength'), v('boatLength') ? `${v('boatLength')} m` : ''),
      line(t('location'), v('location')),
      line(t('timing'), v('timing') ? t(`timingOptions.${v('timing')}`) : ''),
      '',
      v('message'),
    ]
      .filter((l, i, arr) => l !== '' || (arr[i - 1] ?? '') !== '')
      .join('\n');
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);
    setStatus('idle');
    const body = buildBody(e.currentTarget);
    const mail = `mailto:info@fibramartarraco.com?subject=${encodeURIComponent(t('subject'))}&body=${encodeURIComponent(body)}`;
    setMailHref(mail);
    const win = window.open(`https://wa.me/34609874869?text=${encodeURIComponent(body)}`, '_blank', 'noopener');
    setIsSubmitting(false);
    setStatus(win === null ? 'error' : 'success');
  };

  const serviceOptions = [
    { value: 'composite', label: t('serviceOptions.composite') },
    { value: 'refit', label: t('serviceOptions.refit') },
    { value: 'painting', label: t('serviceOptions.painting') },
    { value: 'fiberglass', label: t('serviceOptions.fiberglass') },
    { value: 'gelcoat', label: t('serviceOptions.gelcoat') },
    { value: 'osmosis', label: t('serviceOptions.osmosis') },
    { value: 'polishing', label: t('serviceOptions.polishing') },
    { value: 'custom', label: t('serviceOptions.custom') },
    { value: 'other', label: t('serviceOptions.other') },
  ];

  return (
    <div className="bg-card rounded-2xl border border-border p-8 lg:p-10">
      <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-foreground mb-8">
        {t('title')}
      </h2>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="grid gap-6 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="name">{t('name')}</Label>
            <Input
              id="name"
              name="name"
              required
              autoComplete="name"
              className="h-12"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">{t('email')}</Label>
            <Input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              className="h-12"
            />
          </div>
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="phone">{t('phone')}</Label>
            <Input
              id="phone"
              name="phone"
              type="tel"
              autoComplete="tel" required
              className="h-12"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="service">{t('service')}</Label>
            <Select name="service">
              <SelectTrigger className="h-12">
                <SelectValue placeholder="Seleccionar servicio" />
              </SelectTrigger>
              <SelectContent>
                {serviceOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="boatType">{t('boatType')}</Label>
            <Input
              id="boatType"
              name="boatType"
              placeholder="Velero 24 m, motor yacht 30 m…"
              className="h-12"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="boatLength">{t('boatLength')}</Label>
            <Input
              id="boatLength"
              name="boatLength"
              type="number"
              placeholder="Ej: 18"
              className="h-12"
            />
          </div>
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="location">{t('location')}</Label>
            <Input id="location" name="location" placeholder="Port Tarraco, Cambrils, Barcelona…" className="h-12" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="timing">{t('timing')}</Label>
            <Select name="timing">
              <SelectTrigger id="timing" className="h-12">
                <SelectValue placeholder="—" />
              </SelectTrigger>
              <SelectContent>
                {(['urgent', 'months', 'season', 'flexible'] as const).map((k) => (
                  <SelectItem key={k} value={k}>
                    {t(`timingOptions.${k}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="message">{t('message')}</Label>
          <Textarea
            id="message"
            name="message"
            required
            rows={5}
            placeholder="Describa su proyecto o consulta..."
            className="resize-none"
          />
        </div>

        <p className="text-sm text-muted-foreground">{t('photosHint')}</p>

        {status !== 'idle' && (
          <div role="status" className="p-4 rounded-lg bg-green-50 border border-green-200 text-green-800">
            {t('success')}{' '}
            {mailHref && (
              <a className="underline" href={mailHref}>
                {t('submitAlt')}
              </a>
            )}
          </div>
        )}

        <Button
          type="submit"
          disabled={isSubmitting}
          size="lg"
          className="w-full bg-accent text-accent-foreground hover:bg-accent/90"
        >
          {isSubmitting ? (
            <>
              <div className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
              {t('submitting')}
            </>
          ) : (
            <>
              <Send className="mr-2 h-4 w-4" />
              {t('submit')}
            </>
          )}
        </Button>
      </form>
    </div>
  );
}
