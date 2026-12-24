const WEBSITE_CONTENT_DEFAULTS = {
  hero: {
    eyebrow: 'Keepers Adventures',
    headlineLine1: 'NOT JUST OFF-ROAD.',
    headlineLine2: 'A WAY OF LIFE.',
    support:
      'Keepers Adventures is a premium off-road community built on exploration, responsibility, and shared experience — desert, mountain, and everything beyond the paved road.',
    imageUrl: '/media/heroes/home.jpg',
    videoUrl: '',
    imageAlt: 'Keepers Adventures vehicles at sunset in the desert',
    useCarousel: true,
    primaryCtaLabel: 'Explore Adventures',
    primaryCtaHref: '/adventures',
    secondaryCtaLabel: 'Become a Keeper',
    secondaryCtaHref: '/contact#membership',
  },
  philosophy: {
    eyebrow: 'Philosophy',
    headline: 'BEYOND THE ROAD. BEYOND THE ORDINARY.',
    body: [
      'Keepers is equality, freedom, responsibility, and community. We organize adventures with care, train with purpose, and move as a collective — not as a hierarchy of egos.',
      'From UAE and Oman beginnings, the platform connects exploration, navigation, education, safety, and partnership into one adventure ecosystem.',
    ],
    imageUrl: '/media/gallery/03-hatta.jpg',
    imageAlt: 'Keepers convoy on rugged terrain',
    closing: 'Explore. Connect.\nLearn. Live.',
  },
  adventures: {
    eyebrow: 'Adventures',
    pageEyebrow: 'Discover',
    headline: 'Upcoming Adventures',
    support:
      'Published drives from the Keepers platform. New trips appear here automatically when they go live.',
    pageNote: 'Registration is completed by approved members in the Keepers App.',
    emptyTitle: 'No upcoming adventures yet',
    empty:
      'No upcoming adventures are published yet. When a trip is published in the Keepers platform, it will appear here.',
    emptyFilterTitle: 'No matching adventures',
    emptyFilterMessage:
      'No published upcoming adventures match your filters right now.',
    errorTitle: 'Upcoming adventures temporarily unavailable',
    errorMessage:
      'We could not reach the Keepers API. Published adventures will appear here when the connection is restored.',
    viewAll: 'View all upcoming',
    viewAdventure: 'View Adventure',
    joinAdventure: 'Join Adventure',
    searchPlaceholder: 'Search by name or location',
    filterLabel: 'Filter',
    searchingLabel: 'Searching…',
    allDifficultiesLabel: 'All difficulties',
    dateTba: 'Date TBA',
    locationTba: 'Location TBA',
    registrationOpen: 'Registration open',
    registrationFull: 'Full',
    registrationUnavailable: 'Unavailable',
    detailUnavailableTitle: 'Adventure unavailable',
    detailUnavailableBody: 'We could not load this adventure from the Keepers API.',
    backToAdventures: 'Back to adventures',
    aboutHeading: 'About this adventure',
    routeHeading: 'Route',
    requirementsHeading: 'Requirements',
    safetyHeading: 'Safety & instructions',
    galleryHeading: 'Gallery',
    registrationEyebrow: 'Registration',
    archiveEyebrow: 'Archive',
    spacesAvailable: 'Spaces available',
    currentlyFull: 'Currently full',
    notOpen: 'Not open',
    alreadyTakenPlace: 'This adventure has already taken place',
    registrationNote:
      'Adventure registration is completed by approved members in the Keepers App. This website does not process registrations directly.',
    archiveNote:
      'Join Adventure is available for published upcoming trips. This page remains as a record of the published adventure.',
    becomeKeeperLabel: 'Become a Keeper',
    allAdventuresLabel: 'All adventures',
    contactSupportLabel: 'Contact support',
    contactSupportNote: 'if you need help with membership or the app.',
    fallbackCoverUrl: '/media/trips/liwa.jpg',
  },
  past: {
    eyebrow: 'Archive',
    headline: 'Past Adventures',
    support:
      'Completed drives, shown so visitors can understand the Keepers experience, community, and terrain.',
    empty:
      'Completed adventures will appear here once trips are marked complete in the Keepers platform.',
    errorTitle: 'Past adventures temporarily unavailable',
    errorMessage: 'We could not load the adventure archive from the Keepers API.',
    viewAdventure: 'View Adventure',
    fallbackDescription: 'A completed Keepers adventure from the published archive.',
  },
  community: {
    eyebrow: 'Community',
    headline: 'MORE THAN A CONVOY. A COMMUNITY.',
    body: 'Rangers and Pre-Rangers guide organized experiences. Members share the road, the campfire, and the discipline that keeps every convoy safe. Belonging here is earned through participation, respect, and readiness — not noise.',
    imageUrl: '/media/gallery/04-liwa.jpg',
    imageAlt: 'Desert expedition atmosphere',
    ctaLabel: 'Enter the community',
    ctaHref: '/community',
    collageImage1Url: '/media/gallery/05-night.jpg',
    collageImage1Alt: 'Night convoy under desert sky',
    collageImage2Url: '/media/gallery/06-jebel.jpg',
    collageImage2Alt: 'Mountain trail convoy',
    collageEyebrow: 'Rangers · Pre-Rangers',
    collageHeadline: 'Guided by those who know the terrain.',
    pageEyebrow: 'Community',
    pageIntro:
      'Keepers is built on belonging, shared experience, and disciplined adventure. Rangers and Pre-Rangers organize and guide. Members participate, learn, and look after one another on and off the trail.',
    privacyNote:
      'Private member posts and personal contact details stay in the app — never on the public web.',
    roles: [
      {
        title: 'Rangers',
        text: 'Experienced organizers who create adventures, scout routes, and uphold safety standards.',
      },
      {
        title: 'Pre-Rangers',
        text: 'Developing leaders supporting operations, convoy readiness, and member experience.',
      },
      {
        title: 'Members',
        text: 'The collective — registering for drives, building capability, and contributing to community culture.',
      },
    ],
    galleryHeadline: 'Gallery',
    galleryUnavailable: 'Gallery photos are temporarily unavailable.',
    galleryEmpty: 'Published gallery photos will appear here.',
    appImageUrl: '/media/gallery/07-fossil.jpg',
    appImageAlt: 'Shared expedition landscape',
    appHeadline: 'Live the community in the app',
    appBody:
      'The Keepers App hosts the community feed, member discovery, trip chat, and adventure albums for approved members. This public page introduces the culture — membership unlocks participation.',
  },
  experience: {
    eyebrow: 'The Keepers Experience',
    headline: 'EVERY JOURNEY IS AN EXPERIENCE.',
    support:
      'Capabilities available to approved members inside the Keepers App — described only where the product is already implemented.',
    items: [
      {
        title: 'Organized adventures',
        text: 'Published expeditions with clear difficulty, meeting points, and requirements — managed through the Keepers App.',
      },
      {
        title: 'Adventure registration',
        text: 'Approved members register, join waitlists, and receive trip updates inside the app.',
      },
      {
        title: 'Routes & GPS',
        text: 'Explorer routes, GPS recording, and offline adventure packs for remote terrain.',
      },
      {
        title: 'Convoy coordination',
        text: 'Live convoy tools help Rangers keep the group aligned when conditions change.',
      },
      {
        title: 'Scouting',
        text: 'Routes are scouted, reviewed, and refined before members commit to the trail.',
      },
      {
        title: 'Recovery support',
        text: 'Recovery Assist supports community help for non-emergency vehicle situations — never a substitute for emergency services.',
      },
      {
        title: 'Progression',
        text: 'Driving levels and Ranger pathways reward capability, safety, and contribution.',
      },
    ],
  },
  academy: {
    eyebrow: 'Keepers Academy',
    headline: 'LEARN THE TERRAIN. MASTER THE ADVENTURE.',
    body: 'Keepers Academy delivers structured training — vehicle fundamentals, terrain skills, recovery awareness, convoy procedures, and more — so capability grows with every mile.',
    emptyTitle: 'Curriculum listing',
    empty:
      'Published Academy manuals will appear here when available. Full lessons and certificates live in the Keepers App for members.',
    imageUrl: '/media/events/workshop.jpg',
    imageAlt: 'Keepers Academy training atmosphere',
    pageImageUrl: '/media/events/workshop.jpg',
    pageImageAlt: 'Training-focused Keepers atmosphere',
    badgeEyebrow: 'In the app',
    badgeBody: 'Lessons, assessments and certificates for approved members.',
    exploreLabel: 'Explore Academy',
    pageEmptyTitle: 'No published manuals yet',
    errorTitle: 'Academy listing unavailable',
    errorMessage: 'Published manuals will appear when the Keepers API is reachable.',
    lessonsNote: 'Lessons & certificates in the Keepers App',
    manualFallbackLabel: 'Manual',
  },
  garage: {
    eyebrow: 'Garage',
    headline: 'BUILT FOR THE UNEXPLORED.',
    body: 'Vehicles are part of the identity. Members maintain digital garage profiles for their builds — the machines that carry the convoy into unexplored ground.',
    imageUrl: '/media/vehicles/primary.jpg',
    imageAlt: 'Off-road vehicle build detail',
    ctaLabel: 'Enter the garage',
    ctaHref: '/garage',
    overlayEyebrow: 'Vehicle culture',
    overlayHeadline: 'The machines that carry the convoy into unexplored ground.',
    pageEyebrow: 'Garage',
    pageHeading: 'Digital garage profiles',
    pageBody:
      'Approved members maintain vehicle profiles in the Keepers App — make, model, imagery, and readiness details used when joining adventures. This public page celebrates the culture without inventing private build specifications.',
    secondaryImageUrl: '/media/gallery/logo-on-vehicle.jpg',
    secondaryImageAlt: 'Keepers branding on expedition vehicle',
  },
  sponsors: {
    eyebrow: 'Sponsors & Partners',
    headline: 'TOGETHER, WE GO FURTHER.',
    viewAllLabel: 'All partners',
    emptyTitle: 'Partners coming soon',
    empty: 'Official partners will appear here once approved in the Keepers platform.',
    pageEyebrow: 'Partners',
    pageIntro:
      'Official approved partners only. Partnerships are managed through the Keepers Admin Portal — this page never invents brands or claims.',
    pageEmptyTitle: 'No partners listed yet',
    errorTitle: 'Partners unavailable',
    errorMessage: 'Sponsor records could not be loaded from the Keepers API.',
    visitLabel: 'Visit partner',
  },
  about: {
    eyebrow: 'About Keepers',
    title: 'NOT JUST OFF-ROAD.\nA WAY OF LIFE.',
    mission:
      'Evolve Keepers into an intelligent adventure platform connecting exploration, navigation, community, education, safety, technology, and commercial partnerships.',
    philosophyLabel: 'Philosophy',
    philosophy:
      'Equality, freedom, responsibility, and community — without unnecessary social hierarchies or competition between members.',
    regionLabel: 'Region',
    region: 'Designed to scale internationally, beginning with the UAE and Oman.',
    closing: 'Explore. Connect. Learn. Live.',
    imageUrl: '/media/heroes/about.jpg',
    imageAlt: 'Keepers Adventures community announcement',
  },
  contact: {
    eyebrow: 'Contact',
    headline: 'GET IN TOUCH.',
    intro:
      'Membership questions, adventure enquiries, partnerships, and app support. We respond within 1–2 business days.',
    formHeading: 'Send a message',
    nameLabel: 'Name',
    emailLabel: 'Email',
    topicLabel: 'Topic',
    messageLabel: 'Message',
    submitLabel: 'Open email draft',
    successNote:
      'Your email client should open a draft. If nothing opened, email us directly — this site does not claim a message was delivered until you send it.',
    supportEmail: 'support@keepers.ae',
    helloEmail: 'hello@keepersadventures.ae',
    instagramUrl: 'https://www.instagram.com/keepersadventure/',
    instagramHandle: '@keepersadventure',
    membershipEyebrow: 'Become a Keeper',
    membershipTitle: 'Membership is approved through the Keepers App.',
    membershipBody:
      'Create an account in the app, complete your profile, and wait for approval. Use this form if you need help getting started or have a partnership enquiry.',
    supportLabel: 'Support',
    generalLabel: 'General',
    instagramLabel: 'Instagram',
  },
  join: {
    eyebrow: 'Join Adventure',
    title: 'Continue in the Keepers App',
    body: 'Registration, membership, and trip updates live in the Keepers Adventures app. This page keeps the selected adventure ID so you can open the correct trip.',
    openApp: 'Open in Keepers App',
    appStore: 'Download on the App Store',
    playStore: 'Get it on Google Play',
    desktopBody:
      'Open the Keepers App on your phone, or download it from the store for your device. After you sign in or create an account, you can return to this adventure.',
    mobileOpening: 'Opening the Keepers App…',
    mobileFallback:
      'If the app did not open, install it from your store, then return to this page and tap Open in Keepers App.',
    deferredUnavailable:
      'After installing the app, return to this page. The selected adventure stays linked here. Automatic restore of this trip after a fresh install is not available yet.',
    authNote:
      'If you need to sign in or sign up, the app will ask you first. After authentication, open this adventure again from the app or from this page.',
    tripIdLabel: 'Adventure ID',
    pastTitle: 'This adventure is no longer open to join',
    pastBody: 'Joining is available for published upcoming trips. You can still view this adventure.',
    missingTitle: 'Adventure unavailable',
    missingBody: 'This adventure could not be found, or it is not published.',
    backToAdventures: 'Back to adventures',
    viewAdventure: 'View Adventure',
    playStoreNote:
      'The Android listing is not published yet. Open the Keepers App if it is already installed, or use this page again after the Play Store listing is live.',
  },
  legal: {
    eyebrow: 'Legal',
    privacyLabel: 'Privacy Policy',
    termsLabel: 'Terms & Conditions',
    lastUpdatedLabel: 'Last updated',
    onThisPageLabel: 'On this page',
    privacyContactLabel: 'Privacy requests',
    termsContactLabel: 'Questions',
    unavailableMessage: 'This legal document is temporarily unavailable. Please contact',
  },
  navigation: {
    primary: [
      { href: '/', label: 'Home' },
      { href: '/adventures', label: 'Adventures' },
      { href: '/community', label: 'Community' },
      { href: '/academy', label: 'Academy' },
      { href: '/about', label: 'About' },
    ],
    footer: [
      { href: '/adventures', label: 'Adventures' },
      { href: '/community', label: 'Community' },
      { href: '/academy', label: 'Academy' },
      { href: '/garage', label: 'Garage' },
      { href: '/sponsors', label: 'Sponsors' },
      { href: '/about', label: 'About' },
      { href: '/contact', label: 'Contact' },
    ],
    ctaLabel: 'Become a Keeper',
    ctaHref: '/contact#membership',
    menuLabel: 'Menu',
    skipLabel: 'Skip to content',
  },
  footer: {
    tagline: 'Not just off-road. A way of life.',
    closing: 'Explore. Connect. Learn. Live.',
    exploreLabel: 'Explore',
    connectLabel: 'Connect',
    appNote:
      'The Keepers App is the home for membership, adventure registration, Academy, and convoy tools. Store listings will be linked here when published.',
    copyright: '© 2026 Keepers Adventures. All rights reserved.',
  },
  seo: {
    siteName: 'Keepers Adventures',
    defaultDescription:
      'Keepers Adventures is a premium off-road community and adventure ecosystem. Organized expeditions, Ranger-led experiences, Academy training, and a connected lifestyle — beginning in the UAE and Oman.',
    ogImageUrl: '/media/heroes/home.jpg',
    pages: {
      home: { title: '', description: '' },
      about: {
        title: 'About',
        description:
          'Evolve Keepers into an intelligent adventure platform connecting exploration, navigation, community, education, safety, technology, and commercial partnerships.',
      },
      contact: {
        title: 'Contact',
        description:
          'Contact Keepers Adventures for membership, adventure, partnership, or app support enquiries.',
      },
      adventures: {
        title: 'Adventures',
        description:
          'Discover published Keepers Adventures expeditions — locations, dates, difficulty, and registration availability.',
      },
      community: {
        title: 'Community',
        description:
          'The Keepers community — Rangers, Pre-Rangers, and members united by responsible adventure.',
      },
      academy: {
        title: 'Keepers Academy',
        description:
          'Learn the terrain with Keepers Academy — structured training for responsible adventure.',
      },
      garage: {
        title: 'Garage',
        description:
          'Celebrate vehicle culture — the builds that carry Keepers into unexplored terrain.',
      },
      sponsors: {
        title: 'Sponsors & Partners',
        description:
          'Official Keepers Adventures partners who support responsible exploration.',
      },
      privacy: {
        title: 'Privacy Policy',
        description:
          'Privacy Policy for the Keepers Adventures mobile app and membership services.',
      },
      terms: {
        title: 'Terms & Conditions',
        description:
          'Terms & Conditions for Keepers Adventures membership, adventures, and club services.',
      },
    },
  },
  final: {
    eyebrow: 'Start here',
    headline: 'YOUR NEXT ADVENTURE STARTS HERE.',
    body: 'Join the collective. Explore published adventures. Download the Keepers App when it reaches your store.',
    primaryCtaLabel: 'Become a Keeper',
    primaryCtaHref: '/contact#membership',
    secondaryCtaLabel: 'Explore Adventures',
    secondaryCtaHref: '/adventures',
    appNote: 'App store links will appear when published.',
  },
};

module.exports = { WEBSITE_CONTENT_DEFAULTS };
