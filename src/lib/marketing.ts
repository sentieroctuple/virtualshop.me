import type { Language } from './site';

type Benefit = {
  id: 'media' | 'fitting' | 'offer' | 'appointment' | 'live' | 'social' | 'local' | 'pickup' | 'team';
  title: string;
  body: string;
};

type Marketing = {
  nav: string;
  kicker: string;
  title: string;
  accent: string;
  lead: string;
  groups: readonly { label: string; items: readonly Benefit[] }[];
};

export const marketing = {
  fr: {
    nav: 'Marketing',
    kicker: 'Marketing et promotion',
    title: 'Vos campagnes',
    accent: 'en boutique.',
    lead: 'La démo présente un aperçu de la boutique. Pour votre projet, choisissez les options qui conviennent à votre clientèle, de la vente privée au défilé en direct.',
    groups: [
      {
        label: 'Les produits',
        items: [
          {
            id: 'media',
            title: 'Montrer la matière en mouvement',
            body: 'Une vidéo détourée révèle le tombé d’une robe au fil des pas. La fiche peut aussi réunir photos, animations, contenus de votre site et objets 3D à découvrir en réalité augmentée.',
          },
          {
            id: 'fitting',
            title: 'Aider à choisir la taille',
            body: 'Intégrez votre outil d’essayage virtuel ou de recommandation de taille à la fiche produit. Avant de commander, vos clients peuvent comparer la coupe du modèle à celle d’un vêtement qu’ils portent déjà.',
          },
          {
            id: 'offer',
            title: 'Réserver une offre aux membres',
            body: 'Affichez une invitation à une vente privée près des pièces concernées, y compris en réalité augmentée. Programmez les dates et adaptez l’offre à chaque public, des membres du club aux clients VIP.',
          },
        ],
      },
      {
        label: 'Le conseil',
        items: [
          {
            id: 'appointment',
            title: 'Proposer un rendez-vous',
            body: 'Une cliente hésite entre deux sacs. Depuis la boutique, elle réserve un créneau pour que votre équipe la rappelle par téléphone ou lui montre les deux modèles en vidéo.',
          },
          {
            id: 'live',
            title: 'Présenter la collection en direct',
            body: 'Faites découvrir une collection en direct, puis laissez la présentation en rediffusion dans la boutique. Pendant leur visite, vos clients peuvent solliciter un conseiller, avec ou sans rendez-vous.',
          },
          {
            id: 'social',
            title: 'Faire les boutiques à plusieurs',
            body: 'Deux amies font leurs achats ensemble, l’une en magasin, l’autre chez elle. Elles peuvent comparer les coloris d’un manteau et échanger leurs impressions par message ou en vidéo.',
          },
        ],
      },
      {
        label: 'Les magasins',
        items: [
          {
            id: 'local',
            title: 'Donner sa vitrine à chaque adresse',
            body: 'À Paris et à Tokyo, vos équipes composent des vitrines différentes. Chaque magasin peut présenter en ligne sa propre sélection, sa mise en scène et ses offres locales.',
          },
          {
            id: 'pickup',
            title: 'Du panier au retrait en magasin',
            body: 'La boutique reste accessible 24 h sur 24 pour commander en ligne et choisir le retrait en magasin. À la remise du manteau, votre équipe peut proposer une écharpe assortie.',
          },
          {
            id: 'team',
            title: 'Retrouver la même équipe',
            body: 'Les conseillers qui accueillent vos clients en magasin peuvent aussi les accompagner en ligne. Ils connaissent déjà la collection et savent où retrouver chaque pièce dans la boutique virtuelle.',
          },
        ],
      },
    ],
  },
  en: {
    nav: 'Marketing',
    kicker: 'Marketing and promotions',
    title: 'Your campaigns',
    accent: 'in store.',
    lead: 'The demo keeps things simple. For your own store, choose what suits your customers, from a private sale to a live runway show or a one-to-one appointment.',
    groups: [
      {
        label: 'Products',
        items: [
          {
            id: 'media',
            title: 'Show fabric in motion',
            body: 'A video with the background removed shows how a dress moves with each step. The product page can also include photos, animations, web content and 3D models customers can view in augmented reality.',
          },
          {
            id: 'fitting',
            title: 'Help shoppers find their size',
            body: 'Bring your virtual fitting or size recommendation tool into the product page. Before ordering, shoppers can compare the cut with a garment they already wear.',
          },
          {
            id: 'offer',
            title: 'Plan a members-only offer',
            body: 'Place a private sale invitation beside selected pieces, including in augmented reality. Schedule the offer and tailor it to each audience, from loyalty programme members to VIPs.',
          },
        ],
      },
      {
        label: 'Personal service',
        items: [
          {
            id: 'appointment',
            title: 'Offer a private appointment',
            body: 'A shopper is deciding between two bags. From the virtual store, she can book a call with your team or ask to see the two styles side by side on video.',
          },
          {
            id: 'live',
            title: 'Host a live collection preview',
            body: 'Introduce a collection live and keep the recording available in the store. Shoppers can ask an adviser for help as they browse, with or without an appointment.',
          },
          {
            id: 'social',
            title: 'Let friends shop together',
            body: 'One friend is in the store and the other is at home. They can compare coat colours and share opinions by chat or video before making a choice.',
          },
        ],
      },
      {
        label: 'Local stores',
        items: [
          {
            id: 'local',
            title: 'A window for each location',
            body: 'Your Paris and Tokyo teams dress their windows differently. Each location can bring its own selection, displays and local offers into its virtual store.',
          },
          {
            id: 'pickup',
            title: 'From online order to store pickup',
            body: 'Customers can shop around the clock and choose to collect their order in store. When they pick up a coat, your team can suggest a scarf to match.',
          },
          {
            id: 'team',
            title: 'A familiar face online',
            body: 'The same advisers who welcome customers in person can guide them online. They already know the collection and where to find each piece in the virtual store.',
          },
        ],
      },
    ],
  },
  ja: {
    nav: '販促',
    kicker: 'マーケティング',
    title: '売り場から広がる',
    accent: '接客と販促。',
    lead: 'デモでは基本機能をご紹介しています。実際の店舗では、会員限定セールやショーのライブ配信、個別相談の予約など、お客様に合わせて機能をお選びいただけます。',
    groups: [
      {
        label: '商品紹介',
        items: [
          {
            id: 'media',
            title: '生地の動きまで伝える',
            body: '背景を切り抜いた動画で、歩くたびにドレスの裾が揺れる様子を見せられます。商品ページには写真やアニメーション、自社サイトのコンテンツ、ARで見られる3Dモデルも掲載できます。',
          },
          {
            id: 'fitting',
            title: 'サイズ選びをサポート',
            body: 'お使いのバーチャル試着やサイズ提案のツールを商品ページに組み込めます。お客様はお手持ちの服とシルエットを比べてから注文できます。',
          },
          {
            id: 'offer',
            title: '会員限定のセールに招待',
            body: '対象商品のそばに、ARを使った演出などで限定セールの案内を表示できます。開催期間を指定し、クラブ会員やVIPのお客様に合わせて特典を変えられます。',
          },
        ],
      },
      {
        label: 'オンライン接客',
        items: [
          {
            id: 'appointment',
            title: '個別相談をその場で予約',
            body: '二つのバッグで迷ったら、店内から希望の日時を選んで相談を予約できます。スタッフに電話で相談したり、ビデオ通話で二つのバッグを並べて見せてもらったりできます。',
          },
          {
            id: 'live',
            title: '新作をライブで紹介',
            body: '新作をライブで紹介し、配信後も店内で録画を公開できます。スタッフへの相談は、事前予約のほか、その場でも受け付けられます。',
          },
          {
            id: 'social',
            title: '離れた友人と一緒に買い物',
            body: '一人は実店舗から、もう一人は自宅から、同じコートを見比べられます。チャットやビデオ通話でお互いの意見を聞きながら、色を選べます。',
          },
        ],
      },
      {
        label: '実店舗との連携',
        items: [
          {
            id: 'local',
            title: '店舗ごとの魅力をオンラインでも',
            body: 'パリと東京では、ショーウィンドウを飾る商品も異なります。店舗ごとに品ぞろえやディスプレイを再現し、地域限定のキャンペーンもご案内できます。',
          },
          {
            id: 'pickup',
            title: 'オンラインで注文、店頭で受け取り',
            body: '24時間いつでも注文でき、受け取り場所に実店舗を指定できます。コートをお渡しする際に、スタッフが似合うマフラーをご提案することもできます。',
          },
          {
            id: 'team',
            title: 'いつものスタッフがご案内',
            body: '実店舗で接客するスタッフが、オンラインでもお客様をご案内できます。商品の特徴も売り場も知っているので、お探しの一着をバーチャルストアでもご紹介できます。',
          },
        ],
      },
    ],
  },
} as const satisfies Record<Language, Marketing>;
