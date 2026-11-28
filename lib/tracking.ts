/**
 * Centralized Pixel Tracking System
 * 
 * Handles: Meta Pixel, TikTok Pixel, GA4
 * Events: PageView, ViewContent, AddToCart, InitiateCheckout, Purchase
 * Features: Attribution-based firing, deduplication, dynamic product data
 * 
 * Usage: Just add Pixel IDs in admin settings — everything works automatically.
 */

import { getAttribution, isFromFacebook, isFromTikTok } from './attribution';

interface ProductData {
  id: string;
  title: string;
  category: string;
  price: number;
  quantity?: number;
}

interface PurchaseData {
  orderId: string;
  total: number;
  items: ProductData[];
}

// ─── Deduplication ───
function wasEventFired(eventKey: string): boolean {
  if (typeof window === 'undefined') return true;
  try { return !!sessionStorage.getItem(eventKey); } catch { return false; }
}

function markEventFired(eventKey: string): void {
  if (typeof window === 'undefined') return;
  try { sessionStorage.setItem(eventKey, '1'); } catch {}
}

// ─── Helper: check if pixel is loaded ───
function hasFbq(): boolean {
  return typeof window !== 'undefined' && !!(window as any).fbq;
}

function hasTtq(): boolean {
  return typeof window !== 'undefined' && !!(window as any).ttq;
}

function hasGtag(): boolean {
  return typeof window !== 'undefined' && !!(window as any).gtag;
}

// ─── ViewContent ───
export function trackViewContent(product: ProductData): void {
  if (typeof window === 'undefined') return;

  // Meta Pixel — fires for all traffic (standard event for optimization)
  if (hasFbq()) {
    (window as any).fbq('track', 'ViewContent', {
      content_ids: [product.id],
      content_name: product.title,
      content_category: product.category,
      content_type: 'product',
      value: product.price,
      currency: 'BDT',
    });
  }

  // TikTok Pixel
  if (hasTtq()) {
    (window as any).ttq.track('ViewContent', {
      content_id: product.id,
      content_name: product.title,
      content_type: 'product',
      value: product.price,
      currency: 'BDT',
    });
  }

  // GA4
  if (hasGtag()) {
    (window as any).gtag('event', 'view_item', {
      currency: 'BDT',
      value: product.price,
      items: [{ item_id: product.id, item_name: product.title, item_category: product.category, price: product.price }],
    });
  }
}

// ─── AddToCart ───
export function trackAddToCart(product: ProductData): void {
  if (typeof window === 'undefined') return;

  // Meta Pixel
  if (hasFbq()) {
    (window as any).fbq('track', 'AddToCart', {
      content_ids: [product.id],
      content_name: product.title,
      content_category: product.category,
      content_type: 'product',
      value: product.price,
      currency: 'BDT',
      num_items: 1,
    });
  }

  // TikTok Pixel
  if (hasTtq()) {
    (window as any).ttq.track('AddToCart', {
      content_id: product.id,
      content_name: product.title,
      content_type: 'product',
      value: product.price,
      currency: 'BDT',
      quantity: 1,
    });
  }

  // GA4
  if (hasGtag()) {
    (window as any).gtag('event', 'add_to_cart', {
      currency: 'BDT',
      value: product.price,
      items: [{ item_id: product.id, item_name: product.title, item_category: product.category, price: product.price, quantity: 1 }],
    });
  }
}

// ─── InitiateCheckout ───
export function trackInitiateCheckout(items: ProductData[], total: number): void {
  if (typeof window === 'undefined') return;

  // Meta Pixel
  if (hasFbq()) {
    (window as any).fbq('track', 'InitiateCheckout', {
      content_ids: items.map(i => i.id),
      content_type: 'product',
      value: total,
      currency: 'BDT',
      num_items: items.length,
    });
  }

  // TikTok Pixel
  if (hasTtq()) {
    (window as any).ttq.track('InitiateCheckout', {
      content_type: 'product',
      value: total,
      currency: 'BDT',
      quantity: items.length,
    });
  }

  // GA4
  if (hasGtag()) {
    (window as any).gtag('event', 'begin_checkout', {
      currency: 'BDT',
      value: total,
      items: items.map(i => ({ item_id: i.id, item_name: i.title, item_category: i.category, price: i.price, quantity: i.quantity || 1 })),
    });
  }
}

// ─── Purchase (Attribution-gated, deduplicated) ───
export function trackPurchase(data: PurchaseData): boolean {
  if (typeof window === 'undefined') return false;

  // Deduplication check
  const dedupeKey = `purchase_tracked_${data.orderId}`;
  if (wasEventFired(dedupeKey)) return false;
  markEventFired(dedupeKey);

  const attribution = getAttribution();
  const eventId = `purchase_${data.orderId}`;
  const contentIds = data.items.map(i => i.id);
  const contentNames = data.items.map(i => i.title);
  const categories = Array.from(new Set(data.items.map(i => i.category)));

  // ─── Meta Pixel — ONLY for Facebook traffic ───
  if (isFromFacebook() && hasFbq()) {
    (window as any).fbq('track', 'Purchase', {
      content_ids: contentIds,
      content_name: contentNames.join(', '),
      content_category: categories.join(', '),
      contents: data.items.map(i => ({ id: i.id, quantity: i.quantity || 1, item_price: i.price })),
      value: data.total,
      currency: 'BDT',
      num_items: data.items.length,
      content_type: 'product',
      order_id: data.orderId,
    }, { eventID: eventId });
  }

  // ─── TikTok Pixel — ONLY for TikTok traffic ───
  if (isFromTikTok() && hasTtq()) {
    (window as any).ttq.track('CompletePayment', {
      content_id: contentIds[0],
      content_type: 'product',
      content_name: contentNames.join(', '),
      quantity: data.items.length,
      value: data.total,
      currency: 'BDT',
    });
  }

  // ─── GA4 — fires for all traffic ───
  if (hasGtag()) {
    (window as any).gtag('event', 'purchase', {
      transaction_id: data.orderId,
      value: data.total,
      currency: 'BDT',
      traffic_source: attribution?.source || 'unknown',
      items: data.items.map(i => ({
        item_id: i.id,
        item_name: i.title,
        item_category: i.category,
        price: i.price,
        quantity: i.quantity || 1,
      })),
    });
  }

  return true;
}
