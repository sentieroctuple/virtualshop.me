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
      focusLink: 'Discover our expertise', feature: 'The demo collection', productLink: 'View the piece',
      ending: 'What would your space look like online?', endText: 'Tell us about your collection, your audience and the place you want to bring to life.',
    },
    expertise: {
      kicker: 'Our expertise', title: 'Designing the visit.', lead: 'A convincing virtual boutique starts with the space, the light and the way people discover a collection.',
      methods: [
        ['Capture a real place', 'We choose the visitor’s first viewpoint, prepare the displays and plan around mirrors and reflections. Panoramic photography preserves the character of the store.'],
        ['Build a new interior', 'A 3D set can stage a collection before a physical shop exists. We design the circulation, materials and display furniture, then render the panoramas.'],
        ['Connect the products', 'Interactive markers link a detail in the room to its product page. A catalogue or a merchant’s existing store, including Shopify, can form the next step in a commissioned project.'],
      ],
      next: 'Gaussian Splatting', nextText: 'A series of photographs taken from different positions can reconstruct a scene visitors can move through. We explore this approach for showrooms where changing viewpoint tells the story of an object or a space.',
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
      focusLink: 'Découvrir notre méthode', feature: 'La collection démo', productLink: 'Découvrir la pièce',
      ending: 'Et si on visitait votre boutique en ligne ?', endText: 'Parlez-nous de votre collection, de votre public et du lieu que vous souhaitez faire découvrir.',
    },
    expertise: {
      kicker: 'Notre savoir-faire', title: 'Composer la visite.', lead: 'Une boutique virtuelle convaincante se prépare sur le terrain, dans le choix de la lumière, de la mise en scène et du premier regard sur la collection.',
      methods: [
        ['Photographier un lieu réel', 'Nous repérons le point d’entrée, préparons les présentoirs et choisissons les angles pour maîtriser miroirs et reflets. La photographie panoramique conserve le caractère du magasin.'],
        ['Concevoir un décor en 3D', 'Un espace de synthèse permet de présenter une collection avant même l’ouverture d’un magasin. Nous dessinons les circulations, les matières et le mobilier, puis produisons les panoramas.'],
        ['Relier les produits', 'Un repère dans la scène ouvre la fiche correspondante. Selon le projet, le parcours peut se poursuivre dans un catalogue ou sur le site marchand de l’enseigne, par exemple une boutique Shopify.'],
      ],
      next: 'Gaussian Splatting', nextText: 'Une série de photographies prises depuis plusieurs positions permet de reconstruire une scène où le visiteur peut se déplacer. Nous explorons cette approche pour les showrooms où un changement de point de vue révèle la forme d’un objet ou le volume d’un espace.',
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
      focusLink: '制作手法を見る', feature: 'デモコレクション', productLink: 'アイテムを見る',
      ending: 'あなたの店舗をオンラインに。', endText: '紹介したいコレクション、届けたいお客様、再現したい空間についてお聞かせください。',
    },
    expertise: {
      kicker: '制作手法', title: '店内体験を設計する。', lead: '空間に射す光、商品の並び方、訪れた人が最初に目にする景色。バーチャルブティックの制作は、これらを丁寧に読み解くところから始まります。',
      methods: [
        ['実在する場所を撮影する', '最初の視点を決め、陳列を整え、鏡やガラスへの映り込みを確認します。パノラマ撮影で店舗本来の雰囲気を残します。'],
        ['3Dで空間をつくる', '実店舗がオープンする前でも、コレクションの世界観を表現できます。動線、素材、什器を設計し、パノラマを制作します。'],
        ['空間と商品を結ぶ', '店内のマーカーから商品詳細を開けます。案件に応じて、カタログやShopifyなどの既存ECサイトへつなぐ構成も可能です。'],
      ],
      next: 'Gaussian Splatting', nextText: 'さまざまな位置から撮影した写真をもとに空間を再構成し、その中を移動しながら見る技術です。視点の変化によって作品の形や空間の奥行きが伝わるショールームへの活用を探っています。',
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
