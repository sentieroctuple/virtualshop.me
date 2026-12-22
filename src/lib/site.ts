export const languages = ['en', 'fr', 'ja'] as const;
export type Language = (typeof languages)[number];
export const languageNames = { en: 'English', fr: 'Français', ja: '日本語' };
export const paths = {
  home: '', expertise: 'expertise/', demo: 'demo/', company: 'company/',
  contact: 'contact/', product: 'collection/wcoat030/',
} as const;
export type Page = keyof typeof paths;

export function url(lang: Language, page: Page) {
  return `/${lang}/${paths[page]}`;
}

export const coat = {
  reference: 'WCOAT030',
  name: 'Single Blade Wool Coat',
  views: [
    '/media/wcoat030-front.webp', '/media/wcoat030-side.webp', '/media/wcoat030-back.webp',
  ],
  merchantUrl: null as string | null,
};

export const content = {
  en: {
    nav: { home: 'Home', expertise: 'Expertise', demo: 'Virtual boutique', company: 'Studio', contact: 'Contact', product: 'Single Blade Wool Coat' },
    skip: 'Skip to content', menu: 'Menu', language: 'Language', navLabel: 'Main navigation', homeLabel: 'Virtualshop.me home',
    signature: 'Powered by 360tovisit', talk: 'Discuss a project', visit: 'Explore the boutique',
    home: {
      kicker: 'Immersive retail studio', title: 'Stores in a', accent: 'new dimension.',
      intro: 'We create virtual boutiques and showrooms that let people walk into a brand’s world and discover its products, wherever they are.',
      photo: 'The Virtualshop fashion boutique with white display islands, mannequins and sculptural metal trees.',
      caption: 'Virtualshop fashion boutique', captionDetail: 'Interactive 360° tour', action: 'Enter the 360° boutique',
      focus: 'Inside the studio', focusTitle: 'From a space to an experience.',
      focusBody: 'We photograph real stores and design original spaces in 3D. Every viewpoint brings a collection into focus, from the first look around the room to the details of a single piece.',
      focusLink: 'Discover our expertise',
      ending: 'What would your space look like online?', endText: 'Tell us about your collection, your audience and the place you want to bring to life.',
    },
    expertise: {
      kicker: 'Our expertise', title: 'Designing the visit.', lead: 'Start with a store you know or imagine a new one. We bring in your catalogue and build the right path to checkout for your business.',
      methods: [
        {
          id: 'capture', title: 'Photograph a real store',
          body: 'An industrial panoramic camera captures your store quickly at very high resolution. From the grain of a leather bag to the reflections in the window, the images preserve the atmosphere of the space and the finish of each piece.',
          detail: 'Our team can photograph the store for you. If you change displays frequently, your own team can also capture each new arrangement.',
          alt: 'A panoramic camera on a tripod in front of a handbag display.',
        },
        {
          id: 'design', title: 'Design a store in 3D',
          body: 'Computer-generated imagery gives you the freedom to design beyond the limits of a physical building. We can quickly create an entirely new space or extend a real store using its materials and furniture.',
          detail: 'An arch just behind the window could lead to a pop-up gallery for your next collection.',
          alt: 'A wireframe gallery with curved walls becomes a fully rendered 3D interior.',
        },
        {
          id: 'splatting', title: 'Move freely with Gaussian Splatting',
          body: 'Gaussian Splatting reconstructs a store in 3D from a quick on-site capture. Customers move smoothly through the space without jumping between fixed panoramas. They can walk around a display or step closer to a piece from any angle, just as they would in person.',
          detail: 'Short capture sessions make it practical to refresh the visit whenever your displays change.',
          alt: 'Illustration of a continuous path between displays in a Gaussian Splatting reconstruction.',
        },
        {
          id: 'catalogue', title: 'Match products to your catalogue',
          body: 'Our automated detection system spots products in the store and suggests matching catalogue entries. Shoppers can select an item to open its product page, complete with photos and variants.',
          detail: 'Choose your whole catalogue or curate a selection for each location, season or private sale.',
          alt: 'A coat on a mannequin matched to catalogue reference WCOAT030.',
        },
        {
          id: 'sales', title: 'Add a complete sales channel',
          body: 'Your existing e-commerce site can handle everything from the shopping bag to payment and order tracking. Depending on your setup, we can connect your virtual store to Shopify, WooCommerce or Adobe Commerce.',
          detail: 'If you prefer to run the store independently, we can set up a dedicated back office for your catalogue, pricing, inventory and orders.',
          alt: 'Two ways to run the virtual store, an existing e-commerce platform or a dedicated back office.',
        },
      ] as const,
    },
    company: {
      kicker: 'The studio', title: 'Virtualshop.me', lead: 'We bring retail spaces online, combining 360tovisit technology, panoramic imagery and the visual language of a brand.',
      first: 'A studio for retail spaces', firstText: 'We work with retailers, brands and teams presenting a collection. A virtual boutique can extend the life of a pop-up, open a showroom to distant buyers or make a physical store available between visits.',
      second: 'Our fashion boutique', secondText: 'Our own demonstration store is a 3D-designed interior. Sculptural trees rise above white display islands, while product markers bring visitors closer to the pieces in the collection.',
    },
    demo: {
      kicker: 'Studio demonstration', title: 'The virtual boutique.', lead: 'Follow the floor arrows from the handbags to the footwear lounge. Select the + on a garment, bag or pair of shoes to open its product card.',
      back: 'Back to the boutique',
    },
    product: {
      kicker: 'Demo collection / Womenswear', lead: 'Made from a traceable wool blend in classic brown, this tailored coat has a relaxed fit and a Single Blade design.',
      reference: 'Style reference', views: ['Front view', 'Side view', 'Back view'], gallery: 'Product photographs',
      enlargePhoto: 'Enlarge photo', reducePhoto: 'Back to product details',
      demo: 'This coat is a fictional item created for the demo. Any resemblance to a real product is purely coincidental.', link: 'View at the retailer',
    },
    contact: { kicker: 'Contact the studio', title: 'Let’s discuss your space.', lead: 'A boutique, a showroom or a temporary exhibition. Tell us what you would like visitors to see and do.' },
  },
  fr: {
    nav: { home: 'Accueil', expertise: 'Savoir-faire', demo: 'Boutique virtuelle', company: 'Studio', contact: 'Contact', product: 'Single Blade Wool Coat' },
    skip: 'Aller au contenu', menu: 'Menu', language: 'Langue', navLabel: 'Navigation principale', homeLabel: 'Accueil Virtualshop.me',
    signature: 'Sur une technologie 360tovisit', talk: 'Parler de votre projet', visit: 'Explorer la boutique',
    home: {
      kicker: 'Studio de commerce immersif', title: 'La boutique,', accent: 'en immersion.',
      intro: 'Nous créons des boutiques et des showrooms virtuels pour entrer dans l’univers d’une marque et découvrir ses produits, où que l’on soit.',
      photo: 'La boutique de mode Virtualshop, ses îlots blancs, ses mannequins et ses arbres en métal sculpté.',
      caption: 'Boutique de mode Virtualshop', captionDetail: 'Visite interactive à 360°', action: 'Entrer dans la boutique à 360°',
      focus: 'Notre savoir-faire', focusTitle: 'Donner vie à un espace.',
      focusBody: 'Nous photographions des magasins réels et concevons des décors en 3D. Chaque point de vue guide le regard, de la première impression en entrant jusqu’aux détails d’une pièce.',
      focusLink: 'Découvrir notre méthode',
      ending: 'Et si on visitait votre boutique en ligne ?', endText: 'Parlez-nous de votre collection, de votre public et du lieu que vous souhaitez faire découvrir.',
    },
    expertise: {
      kicker: 'Notre savoir-faire', title: 'Composer la visite.', lead: 'Partez d’une boutique existante ou imaginez un nouveau décor. Nous y intégrons votre catalogue et le parcours d’achat qui convient à votre enseigne.',
      methods: [
        {
          id: 'capture', title: 'Photographier un lieu réel',
          body: 'Une caméra panoramique industrielle à très haute définition saisit rapidement l’ensemble du magasin. Du grain du cuir aux reflets des vitrines, le niveau de détail préserve le caractère du lieu et la qualité de présentation de vos produits.',
          detail: 'Nous réalisons les prises de vue sur place. Si vos collections changent souvent, vos équipes peuvent aussi photographier chaque nouvelle mise en scène.',
          alt: 'Caméra panoramique sur trépied devant un présentoir de maroquinerie.',
        },
        {
          id: 'design', title: 'Concevoir un décor en 3D',
          body: 'En images de synthèse, vous êtes libre d’imaginer une boutique sans les contraintes d’un bâtiment. Nous pouvons créer en peu de temps un espace de vente entièrement inédit, ou prolonger un magasin existant en reprenant ses matières et son mobilier.',
          detail: 'Une arche derrière la vitrine peut ainsi ouvrir sur une galerie éphémère dédiée à votre prochaine collection.',
          alt: 'La structure filaire d’une galerie aux parois courbes prend forme dans un rendu 3D.',
        },
        {
          id: 'splatting', title: 'Se déplacer librement avec le Gaussian Splatting',
          body: 'Le Gaussian Splatting reconstitue la boutique en 3D à partir d’une captation rapide. Vos clients se déplacent en continu, comme en magasin, sans passer d’un panorama fixe à l’autre. Ils peuvent contourner un présentoir ou s’approcher d’une pièce sous l’angle de leur choix.',
          detail: 'La rapidité de la prise de vue permet de renouveler régulièrement la visite, au rythme des changements en rayon.',
          alt: 'Illustration du Gaussian Splatting avec un trajet continu entre deux rayons.',
        },
        {
          id: 'catalogue', title: 'Associer les articles au catalogue',
          body: 'Notre système de détection automatisée repère les produits dans la boutique et propose une correspondance avec les références de votre catalogue. Un clic sur l’article ouvre sa fiche, avec ses photos et ses variantes.',
          detail: 'Pour chaque boutique, choisissez tout le catalogue ou une sélection adaptée au lieu, à la saison ou à une vente privée.',
          alt: 'Le manteau repéré sur le mannequin est associé à la référence WCOAT030 du catalogue.',
        },
        {
          id: 'sales', title: 'Ouvrir un canal de vente complet',
          body: 'Du panier au paiement et au suivi des commandes, votre boutique virtuelle peut s’appuyer sur votre site e-commerce actuel. Selon votre configuration, nous pouvons la connecter à Shopify, WooCommerce ou Adobe Commerce.',
          detail: 'Vous préférez la gérer séparément ? Nous pouvons mettre en place un back-office dédié pour administrer votre catalogue, vos prix, vos stocks et vos commandes.',
          alt: 'Deux options pour gérer les ventes de la boutique virtuelle, le site marchand existant ou un back-office dédié.',
        },
      ] as const,
    },
    company: {
      kicker: 'Le studio', title: 'Virtualshop.me', lead: 'Nous transposons les espaces de vente sur le web en associant la technologie 360tovisit, l’image panoramique et l’identité visuelle de chaque marque.',
      first: 'Un studio au service des enseignes', firstText: 'Nous accompagnons les commerces, les marques et les équipes qui présentent une collection. Une boutique virtuelle prolonge un pop-up, ouvre un showroom aux acheteurs éloignés ou permet de retrouver un magasin entre deux visites.',
      second: 'Notre boutique de mode', secondText: 'Nous avons conçu en 3D l’intérieur de notre magasin de démonstration. Des arbres sculpturaux surplombent les îlots de présentation, où des repères invitent à découvrir les pièces de la collection.',
    },
    demo: {
      kicker: 'Démonstration du studio', title: 'La boutique virtuelle.', lead: 'Suivez les flèches au sol, de la maroquinerie au salon des chaussures. Touchez le + sur un vêtement, un sac ou une paire de chaussures pour ouvrir sa fiche.',
      back: 'Retour à la boutique',
    },
    product: {
      kicker: 'Collection démo / Mode femme', lead: 'Ce manteau brun de coupe tailleur est confectionné dans un mélange de laine traçable. Il présente une coupe décontractée et le dessin caractéristique du modèle Single Blade.',
      reference: 'Référence', views: ['Vue de face', 'Vue de profil', 'Vue de dos'], gallery: 'Photographies du produit',
      enlargePhoto: 'Agrandir la photo', reducePhoto: 'Revenir à la fiche produit',
      demo: 'Ce manteau est un article fictif créé pour la démonstration. Toute ressemblance avec un produit réel est purement fortuite.', link: 'Voir chez le marchand',
    },
    contact: { kicker: 'Contacter le studio', title: 'Parlons de votre espace.', lead: 'Boutique, showroom ou exposition éphémère… Que souhaitez-vous faire découvrir à vos visiteurs ?' },
  },
  ja: {
    nav: { home: 'ホーム', expertise: '制作手法', demo: 'バーチャルブティック', company: 'スタジオ', contact: 'お問い合わせ', product: 'Single Blade Wool Coat' },
    skip: '本文へ移動', menu: 'メニュー', language: '言語', navLabel: 'メインナビゲーション', homeLabel: 'Virtualshop.me ホーム',
    signature: '360tovisitの技術を採用', talk: '制作を相談する', visit: 'ブティックを体験する',
    home: {
      kicker: '没入型リテールのデザインスタジオ', title: 'お店との出会いを、', accent: '新しいかたちで。',
      intro: 'ブランドの世界に入り、商品を手に取るように眺める。そんな体験を届けるバーチャルブティックとショールームを制作しています。',
      photo: '白い展示台、マネキン、金属製の樹木を配したVirtualshopのファッションブティック。',
      caption: 'Virtualshop ファッションブティック', captionDetail: '360°バーチャルツアー', action: '360°で店内を見る',
      focus: 'スタジオの仕事', focusTitle: '空間から、体験をつくる。',
      focusBody: '実店舗の撮影から、3Dで設計するオリジナル空間まで。店内に入った瞬間の印象と、一着のディテールを結ぶ視点を設計します。',
      focusLink: '制作手法を見る',
      ending: 'あなたの店舗をオンラインに。', endText: '紹介したいコレクション、届けたいお客様、再現したい空間についてお聞かせください。',
    },
    expertise: {
      kicker: '制作手法', title: '店内体験を設計する。', lead: '実店舗を撮影する方法から、自由な発想で空間をつくる方法まで。店舗に合わせて商品カタログを組み込み、購入までの流れを設計します。',
      methods: [
        {
          id: 'capture', title: '実店舗を高精細に撮影',
          body: '産業用の超高解像度パノラマカメラで、店内を短時間で撮影します。革のきめやショーウィンドウに映る光まで捉え、店舗の雰囲気と商品の上質な仕上がりを伝えます。',
          detail: '撮影は当社にお任せいただけます。売り場をこまめに更新したい場合は、ディスプレイを変えるたびに店舗スタッフが撮影することも可能です。',
          alt: 'バッグの売り場に三脚で設置したパノラマカメラ。',
        },
        {
          id: 'design', title: '3DCGで自由に空間を設計',
          body: '建物の制約を離れて、理想の売り場を自由に描けます。ゼロから新しい空間を短期間で制作するほか、実店舗の素材や什器を取り入れて売り場を拡張することもできます。',
          detail: '例えば、ショーウィンドウの奥にアーチを設け、その先に新作だけを集めた期間限定のギャラリーをつくれます。',
          alt: '曲面のあるギャラリーをワイヤーフレームから完成イメージへと仕上げる様子。',
        },
        {
          id: 'splatting', title: 'Gaussian Splattingで店内を自由に移動',
          body: '短時間の撮影で得た画像から、Gaussian Splattingで店内を立体的に再構成します。固定されたパノラマを切り替えることなく、実店舗を歩くように滑らかに移動できます。什器の裏に回ったり、好きな角度から商品に近づいたりできます。',
          detail: '撮影にかかる時間が短いため、売り場の変更に合わせて定期的に撮り直せます。',
          alt: 'Gaussian Splattingで再構成した店内を自由に歩くイメージ。',
        },
        {
          id: 'catalogue', title: '商品を検出してカタログと連携',
          body: '自動検出システムが店内の商品を見つけ、カタログから該当する品番の候補を提示します。お客様が商品を選ぶと、写真や色・サイズを確認できる商品ページが開きます。',
          detail: '店舗ごとに全商品を掲載するほか、地域やシーズン、会員限定セールに合わせて商品を絞り込めます。',
          alt: 'マネキンのコートを検出し、カタログの品番WCOAT030に紐付ける例。',
        },
        {
          id: 'sales', title: '購入まで完結する販売チャネル',
          body: 'カートから決済、注文状況の確認まで、既存のECサイトを活用できます。ご利用の環境に応じてShopify、WooCommerce、Adobe Commerceなどと連携できます。',
          detail: 'バーチャルストアを独立して運営する場合は、商品、価格、在庫、注文を管理する専用の管理画面を構築できます。',
          alt: '既存のECサイトとの連携と専用管理画面による運営の二つの方式。',
        },
      ] as const,
    },
    company: {
      kicker: 'スタジオについて', title: 'Virtualshop.me', lead: '360tovisitの技術とパノラマ画像にブランドの表現を組み合わせ、店舗空間をオンラインへと広げます。',
      first: 'ブランドと店舗のために', firstText: '小売店、ブランド、コレクションを発表するチームに向けて制作しています。会期を終えたポップアップや、遠方のバイヤーに向けたショールーム、来店後にもう一度眺めたい店舗など、用途に応じて体験を設計します。',
      second: '私たちのファッションブティック', secondText: '自社のデモ店舗は3Dで設計した空間です。彫刻のような樹木の下に白い展示台を配置。商品マーカーからコレクションの各アイテムを詳しく見ることができます。',
    },
    demo: {
      kicker: 'スタジオの制作例', title: 'バーチャルブティック', lead: '床の矢印をたどって、バッグ売り場からシューズラウンジまで店内を巡れます。服やバッグ、靴の＋マークを選ぶと、商品の詳細が開きます。',
      back: 'ブティックに戻る',
    },
    product: {
      kicker: 'デモコレクション / ウィメンズ', lead: '原料の由来をたどれるウール混素材を使った、クラシックなブラウンのテーラードコート。ゆったりとしたシルエットに、シングルブレードのデザインを合わせました。',
      reference: '品番', views: ['正面', '側面', '背面'], gallery: '商品写真',
      enlargePhoto: '写真を拡大', reducePhoto: '商品詳細に戻る',
      demo: 'このコートはデモ用の架空の商品です。実在の商品と似ている点があっても、偶然の一致です。', link: '販売店で見る',
    },
    contact: { kicker: 'お問い合わせ', title: '空間づくりのご相談', lead: '店舗やショールーム、期間限定の展示など、訪れる方にどのような体験を届けたいか、お聞かせください。' },
  },
};
