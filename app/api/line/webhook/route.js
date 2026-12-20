
import { createHmac, timingSafeEqual } from 'crypto';
import { createClient } from '@supabase/supabase-js';

import { getProductPriceInfo, formatPrice } from '@/lib/price-logic';
import { normalizeImageList, formatPromoDate } from '@/lib/product-display';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SITE_URL = 'https://www.imstickerpro.shop';
const MAX_PRODUCTS = 8;

// คำค้นหาสำหรับระบบแนะนำวิธีสั่งซื้อ
const PURCHASE_KEYWORDS = [
  'ซื้อยังไง',
  'ขาย',
  'ขายยังไง',
  'ขายแบบไหน',
  'สั่งซื้อยังไง',
  'สั่งซื้อ',
  'ซื้อ',
  'ซื้อแบบไหน',
  'วิธีซื้อ',
  'วิธีสั่งซื้อ',
  'วิธีการสั่งซื้อ',
  'อยากซื้อสติ๊กเกอร์',
  'ซื้อสติ๊กเกอร์ไลน์',
  'ซื้ออิโมจิ',
  'ซื้ออีโมจิ',
  'ซื้อธีม',
  'ขั้นตอนการซื้อ',
  'สอบถามวิธีซื้อ',
  'สั่งของยังไง',
  'ซื้อสินค้า',
];

// คำค้นหาสำหรับระบบตอบตารางราคาปกติ
const PRICE_KEYWORDS = [
  'ราคา',
  'ราคาเหรียญ',
  'ราคาปกติ',
  'สอบถามราคา',
  'ขอทราบเรต',
  'ขอทราบเรท',
  'เรตราคา',
  'เรต',
  'เรท',
  'เรทราคา',
  'ตารางราคา',
  'สติ๊กเกอร์กี่บาท',
  'สติกเกอร์กี่บาท',
  'ธีมกี่บาท',
  'อิโมจิกี่บาท',
  'อีโมจิกี่บาท',
  'เมโลดี้กี่บาท',
  'ค่าบริการ',
];

// ข้อความแนะนำวิธีสั่งซื้อ
function createPurchaseGuideMessage() {
  return {
    type: 'text',
    text:
      '🛍️ วิธีสั่งซื้อสติ๊กเกอร์ อิโมจิ ธีม และเมโลดี้ LINE\n\n' +
      'สามารถเลือกซื้อสินค้าได้ 2 ช่องทาง\n\n' +
      '1. เลือกสินค้าจาก LINE STORE\n' +
      'เลือกสติ๊กเกอร์ อิโมจิ ธีม หรือเมโลดี้ที่ต้องการจาก LINE STORE ภายในแอป LINE\n\n' +
      '2. เลือกสินค้าจากเว็บไซต์ร้าน\n' +
      'เลือกสินค้าจากเว็บไซต์โปรโมชั่นของร้าน\n' +
      `${SITE_URL}/promotion\n\n` +
      '📌 ขั้นตอนการสั่งซื้อ\n\n' +
      '① เลือกสินค้าที่ต้องการจากช่องทางใดช่องทางหนึ่ง\n\n' +
      '② ส่งลิงก์สินค้าที่ต้องการซื้อให้แอดมิน พร้อม QR Code ของบัญชี LINE ของผู้ที่จะได้รับของขวัญ\n\n' +
      '③ เมื่อเลือกสินค้าครบแล้ว แจ้งแอดมินว่า "รวมยอดได้เลย" แอดมินจะสรุปราคาและแจ้งเลขบัญชีสำหรับโอนเงิน\n\n' +
      '④ หลังจากตรวจสอบยอดชำระเรียบร้อย แอดมินจะจัดส่งของขวัญผ่านระบบส่งของขวัญของ LINE\n\n' +
      '⑤ หากไม่ได้รับข้อความแจ้งเตือน อาจเกิดจากการตั้งค่าความปลอดภัยของบัญชี LINE สามารถเข้าไปตรวจสอบได้ที่ กล่องของขวัญ (Gift Box)\n\n' +
      '💬 ไม่แน่ใจว่าจะเลือกสินค้าอย่างไร?\n' +
      'สามารถติดต่อสอบถามแอดมินได้ เรายินดีช่วยแนะนำครับ\n\n' +
      'ขอบคุณที่ใช้บริการ iM Sticker Shop ❤️',
  };
}

// ข้อความตอบกลับตารางราคาปกติ
function createPriceGuideMessage() {
  return {
    type: 'text',
    text:
      '📌 ร้าน iM Sticker\n\n' +
      '💰 ตารางราคาสินค้าทั่วไป (ไม่ใช่โปรโมชั่น)\n' +
      'ใช้สำหรับสติ๊กเกอร์ / ธีม / อิโมจิ / เมโลดี้ LINE\n\n' +
      '📮 อัปเดตราคา 01/07/69\n' +
      'หมายเหตุ: ราคาอาจมีการปรับขึ้นได้ตลอดเวลา\n\n' +
      '💵 อัตราค่าบริการ\n\n' +
      '📀 10 เหรียญ = 5 บาท\n' +
      '📀 50 เหรียญ = 25 บาท\n' +
      '📀 70 เหรียญ = 35 บาท\n' +
      '📀 85 เหรียญ = 42 บาท\n\n' +
      '📀 100 เหรียญ = 50 บาท\n' +
      '📀 120 เหรียญ = 60 บาท\n' +
      '📀 130 เหรียญ = 65 บาท\n' +
      '📀 150 เหรียญ = 75 บาท\n\n' +
      '🎁 ทางร้านจัดส่งสินค้าในรูปแบบของขวัญ (Gift) ให้กับบัญชี LINE ของผู้รับ\n\n' +
      '❌ ไม่ใช่การเติมเหรียญเข้าบัญชี LINE ของลูกค้า\n\n' +
      '💬 หากต้องการสั่งซื้อ สามารถส่งลิงก์สินค้ามาสอบถามแอดมินได้เลยครับ ❤️',
  };
}

function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error('Missing Supabase environment variables');
  }

  return createClient(url, key);
}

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

function getPromoDate(date) {
  if (!date) return null;

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) return null;

  return formatPromoDate(date);
}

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

// การ์ดสินค้าโปรโมชั่น
function createProductBubble(product) {
  const imageUrl = getValidImageUrl(product);
  const priceInfo = product.priceInfo;

  const bodyContents = [
    {
      type: 'text',
      text: product.name || 'สินค้า LINE Sticker',
      weight: 'bold',
      size: 'sm',
      wrap: true,
      maxLines: 2,
    },
    {
      type: 'text',
      text: 'โปรโมชั่นจากครีเอเตอร์',
      color: '#16A34A',
      size: 'xs',
      weight: 'bold',
      margin: 'xs',
    },
    {
      type: 'separator',
      margin: 'sm',
    },
  ];

  if (priceInfo.mode === 'promo') {
    bodyContents.push(
      {
        type: 'text',
        text: `ราคาปกติ ${formatPrice(priceInfo.originalPrice)}`,
        color: '#999999',
        size: 'xs',
        decoration: 'line-through',
        margin: 'xs',
      },
      {
        type: 'text',
        text: `ราคาพิเศษ ${formatPrice(priceInfo.finalPrice)}`,
        color: '#E53935',
        weight: 'bold',
        size: 'md',
        margin: 'xs',
      }
    );
  } else {
    bodyContents.push({
      type: 'text',
      text: `ราคา ${formatPrice(priceInfo.finalPrice)}`,
      color: '#E53935',
      weight: 'bold',
      size: 'md',
      margin: 'xs',
    });
  }

  const promoDate = getPromoDate(product.promo_end_date);

  if (promoDate) {
    bodyContents.push({
      type: 'text',
      text: `หมดโปรโมชั่น ${promoDate}`,
      size: 'xs',
      color: '#888888',
      margin: 'xs',
      wrap: true,
    });
  }

  const bubble = {
    type: 'bubble',
    size: 'mega',
    body: {
      type: 'box',
      layout: 'vertical',
      paddingAll: '10px',
      spacing: 'xs',
      contents: bodyContents,
    },
    footer: {
      type: 'box',
      layout: 'vertical',
      spacing: 'xs',
      paddingAll: '8px',
      contents: [
        {
          type: 'button',
          style: 'primary',
          color: '#16A34A',
          height: 'sm',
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

// การ์ดดูโปรโมชั่นเพิ่มเติม
function createMorePromotionsBubble() {
  return {
    type: 'bubble',
    size: 'mega',
    body: {
      type: 'box',
      layout: 'vertical',
      paddingAll: '14px',
      spacing: 'sm',
      justifyContent: 'center',
      alignItems: 'center',
      contents: [
        {
          type: 'text',
          text: 'iM Sticker Shop',
          color: '#16A34A',
          weight: 'bold',
          size: 'xs',
          align: 'center',
        },
        {
          type: 'text',
          text: 'ดูสินค้าลดราคาเพิ่มเติม',
          weight: 'bold',
          size: 'md',
          wrap: true,
          align: 'center',
        },
        {
          type: 'separator',
          margin: 'xs',
        },
        {
          type: 'text',
          text: 'พบกับสินค้า LINE Sticker, Emoji และ Theme ราคาพิเศษอีกมากมาย',
          size: 'xs',
          color: '#777777',
          wrap: true,
          align: 'center',
        },
      ],
    },
    footer: {
      type: 'box',
      layout: 'vertical',
      paddingAll: '8px',
      contents: [
        {
          type: 'button',
          style: 'primary',
          color: '#16A34A',
          height: 'sm',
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

      if (event.deliveryContext?.isRedelivery) continue;

      const messageText = event.message.text.trim();
      const replyToken = event.replyToken;

      if (!replyToken) continue;

      // ระบบตอบกลับโปรโมชั่นเดิม
      if (['โปร', 'โปรโมชั่น'].includes(messageText)) {
        const products = await getPromotionProducts();

        if (products.length === 0) {
          await replyToLine(replyToken, {
            type: 'text',
            text: 'ขณะนี้ยังไม่มีสินค้าลดราคาจากครีเอเตอร์ครับ ฝากติดตามโปรโมชั่นใหม่ ๆ ได้ที่ iM Sticker Pro นะครับ 😊',
          });

          continue;
        }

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

        continue;
      }

      // ระบบตอบกลับตารางราคาปกติ
      const isPriceQuestion = PRICE_KEYWORDS.some(keyword =>
        messageText.includes(keyword)
      );

      if (isPriceQuestion) {
        await replyToLine(
          replyToken,
          createPriceGuideMessage()
        );

        continue;
      }

      // ระบบตอบกลับวิธีสั่งซื้อ
      const isPurchaseQuestion = PURCHASE_KEYWORDS.some(keyword =>
        messageText.includes(keyword)
      );

      if (isPurchaseQuestion) {
        await replyToLine(
          replyToken,
          createPurchaseGuideMessage()
        );

        continue;
      }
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
