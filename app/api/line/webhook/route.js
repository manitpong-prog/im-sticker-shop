
import { createHmac, timingSafeEqual } from 'crypto';
import { createClient } from '@supabase/supabase-js';

import { getProductPriceInfo, formatPrice } from '@/lib/price-logic';
import { normalizeImageList, formatPromoDate } from '@/lib/product-display';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SITE_URL = 'https://www.imstickerpro.shop';
const MAX_PRODUCTS = 8;

// เชื่อมต่อ Supabase ด้วย Environment Variables
function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error('Missing Supabase environment variables');
  }

  return createClient(url, key);
}

// ตรวจสอบลายเซ็นจาก LINE
function verifySignature(body, signature) {
  const secret = process.env.LINE_CHANNEL_SECRET;

  if (!secret || !signature) return false;

  const hash = createHmac('sha256', secret)
    .update(body)
    .digest('base64');

  const expected = Buffer.from(hash);
  const received = Buffer.from(signature);

  if (expected.length !== received.length) return false;

  return timingSafeEqual(expected, received);
}

// ตรวจสอบ URL รูปภาพ
function getValidImageUrl(product) {
  const images = normalizeImageList(product.image_list);

  const candidates = [
    product.main_image,
    ...images,
  ];

  for (const image of candidates) {
    if (typeof image !== 'string') continue;

    try {
      const url = new URL(image);

      if (url.protocol === 'https:') {
        return image;
      }
    } catch {
      continue;
    }
  }

  return null;
}

// จัดการวันหมดโปรโมชั่น
function getPromoDate(date) {
  if (!date) return null;

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) return null;

  return formatPromoDate(date);
}

// ดึงสินค้าลดราคาจาก Supabase
async function getPromotionProducts() {
  const supabase = getSupabase();

  const today = new Date().toISOString().slice(0, 10);

  const { data, error } = await supabase
    .from('test_stickers')
    .select(`
      id,
      name,
      type,
      category,
      price,
      main_image,
      image_list,
      is_promotion,
      official_promo,
      promo_price,
      promo_end_date,
      updated_at
    `)
    .eq('is_promotion', true)
    .or('official_promo.is.null,official_promo.eq.false')
    .order('updated_at', { ascending: false })
    .limit(50);

  if (error) {
    console.error('Supabase promotion query error:', error.message);
    throw new Error('Cannot load promotion products');
  }

  return (data || [])
    .filter(product => {
      if (product.promo_end_date) {
        return product.promo_end_date >= today;
      }

      return true;
    })
    .map(product => ({
      ...product,
      priceInfo: getProductPriceInfo(product),
    }))
    .filter(product => product.priceInfo.hasPrice)
    .slice(0, MAX_PRODUCTS);
}

// สร้าง Flex Bubble สำหรับสินค้าแต่ละรายการ
function createProductBubble(product) {
  const imageUrl = getValidImageUrl(product);
  const priceInfo = product.priceInfo;

  const bodyContents = [
    {
      type: 'text',
      text: product.name || 'สินค้า LINE Sticker',
      weight: 'bold',
      size: 'lg',
      wrap: true,
      maxLines: 2,
    },
    {
      type: 'text',
      text: 'โปรโมชั่นจากครีเอเตอร์',
      color: '#16A34A',
      size: 'xs',
      weight: 'bold',
      margin: 'md',
    },
    {
      type: 'separator',
      margin: 'lg',
    },
  ];

  if (priceInfo.mode === 'promo') {
    bodyContents.push(
      {
        type: 'text',
        text: `ราคาปกติ ${formatPrice(priceInfo.originalPrice)}`,
        color: '#999999',
        size: 'sm',
        decoration: 'line-through',
        margin: 'md',
      },
      {
        type: 'text',
        text: `ราคาพิเศษ ${formatPrice(priceInfo.finalPrice)}`,
        color: '#E53935',
        weight: 'bold',
        size: 'xl',
        margin: 'sm',
      }
    );
  } else {
    bodyContents.push({
      type: 'text',
      text: `ราคา ${formatPrice(priceInfo.finalPrice)}`,
      color: '#E53935',
      weight: 'bold',
      size: 'xl',
      margin: 'md',
    });
  }

  const promoDate = getPromoDate(product.promo_end_date);

  if (promoDate) {
    bodyContents.push({
      type: 'text',
      text: `หมดโปรโมชั่น ${promoDate}`,
      size: 'xs',
      color: '#888888',
      margin: 'md',
      wrap: true,
    });
  }

  const bubble = {
    type: 'bubble',
    size: 'mega',
    body: {
      type: 'box',
      layout: 'vertical',
      paddingAll: '16px',
      spacing: 'sm',
      contents: bodyContents,
    },
    footer: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      contents: [
        {
          type: 'button',
          style: 'primary',
          color: '#16A34A',
          action: {
            type: 'uri',
            label: 'ดูสินค้า / สั่งซื้อ',
            uri: `${SITE_URL}/product/${encodeURIComponent(product.id)}`,
          },
        },
      ],
    },
  };

  if (imageUrl) {
    bubble.hero = {
      type: 'image',
      url: imageUrl,
      size: 'full',
      aspectRatio: '1:1',
      aspectMode: 'cover',
    };
  }

  return bubble;
}

// สร้าง Flex Bubble สำหรับดูโปรโมชั่นทั้งหมด
function createMorePromotionsBubble() {
  return {
    type: 'bubble',
    size: 'mega',
    body: {
      type: 'box',
      layout: 'vertical',
      paddingAll: '24px',
      spacing: 'lg',
      justifyContent: 'center',
      alignItems: 'center',
      contents: [
        {
          type: 'text',
          text: 'iM Sticker Shop',
          color: '#16A34A',
          weight: 'bold',
          size: 'sm',
          align: 'center',
        },
        {
          type: 'text',
          text: 'ดูสินค้าลดราคาเพิ่มเติม',
          weight: 'bold',
          size: 'xl',
          wrap: true,
          align: 'center',
        },
        {
          type: 'separator',
          margin: 'md',
        },
        {
          type: 'text',
          text: 'พบกับสินค้า LINE Sticker, Emoji และ Theme ราคาพิเศษอีกมากมาย',
          size: 'sm',
          color: '#777777',
          wrap: true,
          align: 'center',
        },
      ],
    },
    footer: {
      type: 'box',
      layout: 'vertical',
      paddingAll: '16px',
      contents: [
        {
          type: 'button',
          style: 'primary',
          color: '#16A34A',
          action: {
            type: 'uri',
            label: 'ดูโปรโมชั่นทั้งหมด',
            uri: `${SITE_URL}/promotion`,
          },
        },
      ],
    },
  };
}

// ส่งข้อความกลับไปยัง LINE
async function replyToLine(replyToken, message) {
  const accessToken = process.env.LINE_CHANNEL_ACCESS_TOKEN;

  if (!accessToken) {
    throw new Error('Missing LINE_CHANNEL_ACCESS_TOKEN');
  }

  const response = await fetch(
    'https://api.line.me/v2/bot/message/reply',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        replyToken,
        messages: [message],
      }),
    }
  );

  if (!response.ok) {
    const errorText = await response.text();

    console.error('LINE Reply API error:', response.status, errorText);

    throw new Error(`LINE Reply API failed: ${response.status}`);
  }
}

// รับ Webhook จาก LINE
export async function POST(request) {
  try {
    const rawBody = await request.text();

    const signature = request.headers.get('x-line-signature');

    if (!verifySignature(rawBody, signature)) {
      return Response.json(
        { error: 'Invalid signature' },
        { status: 401 }
      );
    }

    const webhook = JSON.parse(rawBody);
    const events = webhook.events || [];

    for (const event of events) {
      if (event.type !== 'message') continue;
      if (event.message?.type !== 'text') continue;

      // ป้องกันการตอบข้อความซ้ำจาก Redelivery
      if (event.deliveryContext?.isRedelivery) continue;

      const messageText = event.message.text.trim();

      // รองรับคำว่า โปร และ โปรโมชั่น
      if (!['โปร', 'โปรโมชั่น'].includes(messageText)) continue;

      const replyToken = event.replyToken;

      if (!replyToken) continue;

      const products = await getPromotionProducts();

      if (products.length === 0) {
        await replyToLine(replyToken, {
          type: 'text',
          text: 'ขณะนี้ยังไม่มีสินค้าลดราคาจากครีเอเตอร์ครับ ฝากติดตามโปรโมชั่นใหม่ ๆ ได้ที่ iM Sticker Pro นะครับ 😊',
        });

        continue;
      }

      // สร้างการ์ดสินค้า 8 รายการ และเพิ่มการ์ดดูโปรโมชั่นทั้งหมดเป็นใบสุดท้าย
      const bubbles = [
        ...products.map(createProductBubble),
        createMorePromotionsBubble(),
      ];

      await replyToLine(replyToken, {
        type: 'flex',
        altText: `โปรโมชั่นจากครีเอเตอร์ ${products.length} รายการ พร้อมดูโปรโมชั่นทั้งหมด`,
        contents: {
          type: 'carousel',
          contents: bubbles,
        },
      });
    }

    return Response.json({ success: true });
  } catch (error) {
    console.error('LINE Webhook error:', error);

    return Response.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
