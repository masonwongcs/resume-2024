import type { WorkHandAnnotation } from '@/components/InfiniteCanvas';

const WORK_HISTORY = [
  {
    name: 'Aquariux',
    url: 'https://www.aquariux.com',
    image: '/images/work/aquariux.jpg',
    thumbnail: '/images/work/aquariux_cutout.webp',
    shareImage: '/images/work/aquariux_cutout.png',
    tile: 'cutout' as const,
    tileShadow: 'baked' as const,
    // Back → front: laptop, then the Assets / Markets / Trade screens stepping
    // out of its display (from: laptop screen centre, anchor: each screen's centre)
    layers: [
      { src: '/images/work/aquariux_layer_laptop.webp', depth: 0.5 },
      {
        src: '/images/work/aquariux_layer_assets.webp',
        depth: 1.2,
        emerge: { from: { x: 28, y: 52.2 }, anchor: { x: 43.1, y: 48.7 }, scale: 0.6 }
      },
      {
        src: '/images/work/aquariux_layer_markets.webp',
        depth: 1.8,
        emerge: { from: { x: 28, y: 52.2 }, anchor: { x: 60.4, y: 43.3 }, scale: 0.5 }
      },
      {
        src: '/images/work/aquariux_layer_trade.webp',
        depth: 2.6,
        emerge: { from: { x: 28, y: 52.2 }, anchor: { x: 77.6, y: 38.6 }, scale: 0.42 }
      }
    ],
    screens: [{ src: '/images/work/aquariux.jpg', alt: 'Aquariux homepage' }],
    description:
      "Led a comprehensive rebuild of Aquariux's fintech website, focusing on enhancing user experience and modernizing the platform. Implemented responsive design principles and integrated advanced financial tools to provide a seamless experience for users across devices. The revamped site significantly improved load times, security features, and overall functionality, resulting in increased user engagement and conversion rates."
  },
  {
    name: 'ArkStack',
    url: 'https://www.arkstack.io',
    image: '/images/work/arkstack.jpg',
    thumbnail: '/images/work/arkstack_group.svg',
    tile: 'cutout' as const,
    description:
      "Spearheaded the development of ArkStack's infrastructure website from the ground up. Created a robust, scalable platform that effectively communicates the company's cloud infrastructure solutions. Incorporated interactive diagrams and real-time system status updates to showcase ArkStack's technological capabilities. The new site has become a crucial tool for lead generation and customer education in the competitive cloud services market."
  },
  {
    name: 'Aesop',
    url: 'https://www.aesop.com',
    image: '/images/work/aesop.jpg',
    thumbnail: '/images/work/aesop_thumbnail.jpg',
    description:
      "Played a key role in maintaining and enhancing Aesop's e-commerce website, ensuring a seamless and luxurious online shopping experience that aligns with the brand's high-end image. Implemented regular updates to improve site performance, optimize product displays, and streamline the checkout process. Collaborated closely with the marketing team to integrate new product launches and promotional campaigns, contributing to increased online sales and customer satisfaction.",
    handAnnotation: {
      note: `i used to work here`,
      srText: 'i used to work here',
      visibility: 'always',
      direction: 'sw',
      anchor: { x: 'right', y: 'top', offsetX: -24, offsetY: -16 },
      labelMaxWidth: 170
    } satisfies WorkHandAnnotation
  },
  {
    name: 'Blonde Boudoir',
    url: 'https://blonde-boudoir-hk.vercel.app',
    image: '/images/work/blondeboudoir.webp',
    thumbnail: '/images/work/blondeboudoir_thumbnail.webp',
    shareImage: '/images/work/blondeboudoir_thumbnail.jpg',
    description:
      "Orchestrated a complete digital transformation for Blonde Boudoir, a high-end hair salon. The website rebuild focused on showcasing their luxurious services, incorporating an elegant design that reflects the salon's sophisticated atmosphere. Enhanced user experience with intuitive navigation and a sleek appointment booking system, resulting in increased online visibility and client engagement."
  },
  {
    name: 'SL Edu',
    url: 'https://sledu.vercel.app',
    image: '/images/work/sledu.jpg',
    thumbnail: '/images/work/sledu_thumbnail.webp',
    shareImage: '/images/work/sledu_thumbnail.jpg',
    description:
      "Spearheaded a comprehensive website rebuild for SL Edu, revolutionizing the educational center's digital presence. The new platform features an intuitive course catalog, streamlined student portal, and responsive design optimized for various devices. This overhaul not only improved user experience but also significantly boosted online enrollments and parent engagement."
  },
  {
    name: 'KC Tint',
    // url: 'https://www.kc-windows.com',
    image: '/images/work/kctint.jpg',
    thumbnail: '/images/work/kctint_thumbnail.webp',
    shareImage: '/images/work/kctint_thumbnail.jpg',
    description:
      'Executed a strategic website redesign for KC Tint, a leading window tinting company. The overhaul focused on showcasing their diverse product range and expertise through an interactive gallery and detailed service pages. Implemented SEO best practices and a user-friendly quote request system, resulting in improved search rankings and increased lead generation.'
  },
  {
    name: 'Jin Investment',
    url: 'https://dev.jininvestment.com',
    image: '/images/work/jin.webp',
    thumbnail: '/images/work/jin_thumbnail.webp',
    shareImage: '/images/work/jin_thumbnail.jpg',
    description:
      "Revitalized Jin Investment's online presence with a cutting-edge website redesign. The new platform features a sophisticated, data-driven interface that highlights real-time market insights and portfolio performance. Integrated secure client portals and interactive investment tools, enhancing user engagement and reinforcing the firm's position as a forward-thinking investment partner."
  },
  {
    name: 'CAS Garage',
    url: 'https://www.casgarage.sg',
    image: '/images/work/casgarage.webp',
    thumbnail: '/images/work/casgarage_cutout.webp',
    shareImage: '/images/work/casgarage_cutout.png',
    tile: 'cutout' as const,
    // Studio render with its own ground shadow (tyre contact + soft pool)
    tileShadow: 'baked' as const,
    // Near and far headlights, in the 1500x900 frame
    tileFlash: {
      style: 'headlight' as const,
      points: [
        { x: 0.313, y: 0.472 },
        { x: 0.101, y: 0.467, size: 0.6 }
      ]
    },
    description:
      'Engineered a comprehensive digital upgrade for CAS Garage, transforming their online presence in the competitive car services sector. The new website showcases their state-of-the-art facilities and diverse range of services through high-quality imagery and detailed service descriptions. Implemented an easy-to-use booking system and customer review platform, significantly improving customer acquisition and retention rates.'
  },
  {
    name: 'Liv3lynft',
    // url: 'https://liv3lynft.vercel.app',
    image: '/images/work/liv3lynft.webp',
    thumbnail: '/images/work/liv3lynft_cutout.webp',
    shareImage: '/images/work/liv3lynft_cutout.png',
    tile: 'cutout' as const,
    // Ground shadow baked in under the treadmill
    tileShadow: 'baked' as const,
    description:
      'Developed an innovative NFT platform for Liv3lynft, specializing in the sale of exclusive digital bib numbers. The website features a seamless integration with blockchain technology, allowing for secure transactions and verifiable ownership. Implemented an intuitive user interface with real-time bidding functionality and a showcase of rare, limited-edition bib numbers, catering to both serious collectors and sports enthusiasts.'
  },
  {
    name: 'Seedverse',
    url: 'https://seedverse.vercel.app',
    image: '/images/work/seedverse.webp',
    thumbnail: '/images/work/seedverse_cutout.webp',
    shareImage: '/images/work/seedverse_cutout.png',
    tile: 'cutout' as const,
    layers: [
      { src: '/images/work/seedverse_layer_back.webp', depth: 0.6 },
      { src: '/images/work/seedverse_layer_front.webp', depth: 2.4 }
    ],
    description:
      'Designed and launched a dynamic landing page for Seedverse, a cutting-edge blockchain enterprise. The page effectively communicates complex blockchain concepts through engaging visuals and concise content. Incorporated interactive elements to demonstrate the potential applications of their technology, successfully attracting potential investors and partners while establishing Seedverse as a thought leader in the blockchain space.'
  },
  // {
  //   name: 'Aspirasi',
  //   url: 'https://aspirasi.co',
  //   image: '/images/work/aspirasi.png',
  //   description:
  //     "Crafted a compelling landing page for Aspirasi, an innovative insurance company. The design emphasizes trust, security, and accessibility, featuring clear product information and easy-to-use quote tools. Incorporated customer testimonials and a streamlined claims process overview, effectively communicating the company's commitment to customer satisfaction and financial peace of mind."
  // },
  {
    name: 'Bond Capital',
    url: 'https://bond.sg',
    image: '/images/work/bond.jpg',
    description:
      "Developed a sophisticated landing page for Bond Capital, positioning them as a premier investment firm. The design balances professionalism with approachability, featuring sleek data visualizations of market trends and investment performance. Integrated a secure client portal and clear calls-to-action, effectively nurturing leads and reinforcing Bond Capital's reputation for financial expertise and client-focused service."
  },
  {
    name: 'Pacific Light',
    url: 'https://pacificlight.com.sg',
    image: '/images/work/pacificlight.png',
    thumbnail: '/images/work/pacificlight_cutout.webp',
    shareImage: '/images/work/pacificlight_cutout.png',
    tile: 'cutout' as const,
    description:
      'Revamped the online presence of Pacific Light, a leading electrical company in Singapore. The new responsive landing page showcases their comprehensive range of services and commitment to sustainable energy solutions. Implemented an intuitive navigation structure and integrated real-time energy-saving calculators, effectively improving user engagement and positioning Pacific Light as an innovative leader in the electrical industry.'
  },
  {
    name: 'Allianz Adventure',
    // url: 'https://www.allianzadventure.com',
    image: '/images/work/allianz.webp',
    thumbnail: '/images/work/allianz_thumbnail.webp',
    shareImage: '/images/work/allianz_thumbnail.jpg',
    description:
      'Conceptualized and built an engaging game page for Allianz, transforming complex insurance concepts into an interactive adventure. The game educates users about various insurance products through fun, scenario-based challenges. Incorporated leaderboards and shareable results to boost user engagement and viral potential, successfully increasing brand awareness and lead generation for Allianz.'
  },
  {
    name: 'React Simple Marquee',
    url: 'https://react-simple-marquee.surge.sh',
    image: '/images/work/marquee.webp',
    thumbnail: '/images/work/marquee_cutout.webp',
    shareImage: '/images/work/marquee_cutout.png',
    tile: 'cutout' as const,
    tileVideo: { marquee: true },
    description:
      'Engineered a user-friendly NPM package for creating dynamic marquee components in React applications. The package offers customizable speed, direction, and styling options, allowing developers to easily implement eye-catching scrolling text or image displays. Includes comprehensive documentation and examples, facilitating quick integration and enhancing the visual appeal of React-based websites.'
  },
  {
    name: 'React Simple Flipclock',
    url: 'https://react-simple-flipclock.surge.sh',
    image: '/images/work/flipclock.webp',
    thumbnail: '/images/work/flipclock_cutout.webp',
    shareImage: '/images/work/flipclock_cutout.png',
    tile: 'cutout' as const,
    tileFit: 1.2,
    tileVideo: { flipclock: true },
    description:
      'Developed a versatile NPM package for integrating stylish flip clock components into React projects. The package features customizable designs, multiple time formats, and countdown functionality. Implemented smooth flip animations and responsive layouts, enabling developers to easily add visually striking time displays to their applications, suitable for various use cases from event countdowns to real-time clocks.'
  },
  {
    name: 'Click to Meow',
    url: 'https://click-to-meow.vercel.app',
    image: '/images/work/clicktomeow.webp',
    video: '/images/work/clicktomeow.webm',
    thumbnail: '/images/work/clicktomeow_cutout.webp',
    shareImage: '/images/work/clicktomeow_cutout.png',
    tile: 'cutout' as const,
    tileFit: 1.35,
    tileVideo: { lottie: '/images/work/clicktomeow_cat.json', scale: 0.8 },
    description:
      "Created a whimsical and interactive web experience that brings joy through the simple act of clicking. Each click triggers a delightful 'meow' sound, accompanied by playful animations. Implemented a variety of cat-themed visual elements and a click counter, providing users with a fun, stress-relieving break in their day and showcasing creative front-end development skills."
  },
  {
    name: 'In My Meow Meow',
    url: 'https://meowmeow-mauve.vercel.app',
    image: '/images/work/meow.webp',
    // Cat cut out from black, ground shadow baked in; poster is frame 0 of the loop
    thumbnail: '/images/work/meow_cutout.webp',
    shareImage: '/images/work/meow_cutout.png',
    tile: 'cutout' as const,
    tileFit: 1.25,
    tileShadow: 'baked' as const,
    // Square 900px centre crop of the 1500x900 frame, so scale 1 lines up with the poster
    tileVideo: {
      webm: '/images/work/meow_cat.webm',
      hevc: '/images/work/meow_cat.mov',
      scale: 1
    },
    // Pops out up-left of the cat's head, in the 1500x900 frame
    tileWord: { text: ['meow!', 'meow~', 'mew!', 'meow meow'], x: 0.3, y: 0.2 },
    description:
      "Developed a charming website that celebrates the internet's favorite animal - cats. The platform fetches and displays a diverse array of cat images on demand, providing users with an endless stream of feline cuteness. Incorporated smooth transitions and lazy loading for optimal performance, creating a seamless and addictive browsing experience for cat enthusiasts.",
    handAnnotation: {
      note: `it's my neighbour's cat`,
      srText: "it's my neighbour's cat",
      visibility: 'always',
      direction: 'sw',
      anchor: { x: 'right', y: 'top', offsetX: -24, offsetY: -16 },
      labelMaxWidth: 190
    } satisfies WorkHandAnnotation
  },
  {
    name: 'Photography Portfolio',
    url: 'https://photo.masonwongcs.com',
    image: '/images/work/photography.webp',
    // X100VI camera render, ground shadow baked in
    thumbnail: '/images/work/photography_cutout.webp',
    shareImage: '/images/work/photography_cutout.png',
    tile: 'cutout' as const,
    tileFit: 1.12,
    tileShadow: 'baked' as const,
    // Flash window on the top plate, in the 1500x900 frame
    tileFlash: { points: [{ x: 0.495, y: 0.308 }] },
    description:
      'Designed and implemented a visually stunning photography portfolio to showcase a personal collection of captivating images. The website features a minimalist design that puts the focus squarely on the photographs, with smooth transitions and a responsive gallery layout. Incorporated category filtering and full-screen viewing options, allowing visitors to immerse themselves in the visual storytelling of each captured moment.',
    handAnnotation: {
      note: `i like to photograph`,
      srText: 'i like to photograph',
      visibility: 'always',
      direction: 'sw',
      anchor: { x: 'right', y: 'top', offsetX: -24, offsetY: -16 },
      labelMaxWidth: 170
    } satisfies WorkHandAnnotation
  },
  {
    name: 'Qore3',
    url: 'https://www.qore3.com',
    image: '/images/work/qore3.jpg',
    // The orange square grows and shrinks away on a loop on the grid; the focus hero shows it still (#still)
    thumbnail: '/images/work/qore3_logomark.svg',
    focusThumbnail: '/images/work/qore3_logomark.svg#still',
    tile: 'cutout' as const,
    tileFit: 1.1,
    screens: [{ src: '/images/work/qore3.jpg', alt: 'Qore3 homepage' }],
    description:
      'Led the front-end development for Qore3, a Web3 infrastructure company focused on building reliable systems for trading desks, fintechs, and Web2 companies entering the space. The site was crafted to reflect Qore3’s clean, technical ethos — with fast performance, responsive layouts, and a modern design system that communicates trust and capability. I worked closely with the brand and content teams to ensure the experience aligned with the company’s positioning as “the infrastructure layer Web3 should’ve had all along.”'
  },
  {
    name: 'Penguin Swim School',
    url: 'https://www.penguinswimschool.sg',
    image: '/images/work/penguin.jpg',
    thumbnail: '/images/work/penguin.webp',
    shareImage: '/images/work/penguin.jpg',
    description:
      'Crafted a comprehensive website for Penguin Swim School, transforming their digital presence to better serve students and parents. The platform features an intuitive class schedule, streamlined enrollment system, and detailed course information that makes it easy for families to find and register for swimming lessons. Implemented a responsive design optimized for mobile devices, ensuring parents can easily access class schedules and manage enrollments on the go. The new site significantly improved online registrations and enhanced communication between the school and its community.'
  },
  {
    name: 'Liverum',
    url: 'https://www.liverum.com',
    image: '/images/work/liverum.jpg',
    thumbnail: '/images/work/liverum_cutout.webp',
    shareImage: '/images/work/liverum_cutout.png',
    tile: 'cutout' as const,
    tileFit: 1.35,
    tileVideo: {
      webm: '/images/work/liverum_logo.webm',
      // Safari/iOS: the Liverum site's own logo.mov (audio stripped), framed looser
      // than the WebM, so it gets its own size and offset to sit on the poster
      hevc: '/images/work/liverum_logo.mov',
      hevcFit: { scale: 0.898, x: -2.8, y: 4.3 },
      scale: 0.8
    },
    description:
      "Designed and developed a modern, responsive website for Liverum, creating a polished digital presence that effectively communicates the company's brand and services. Implemented clean, intuitive navigation and optimized performance to ensure fast load times and seamless user experience across all devices. The site features a contemporary design system that balances visual appeal with functional clarity, helping to establish Liverum's professional online identity and improve user engagement."
  },
  {
    name: 'Progressive Performance',
    url: 'https://www.progressiveperformance.sg',
    image: '/images/work/progressiveperformance.jpg',
    // 3D dumbbell render, ground shadow baked in
    thumbnail: '/images/work/progressiveperformance_cutout.webp',
    shareImage: '/images/work/progressiveperformance_cutout.png',
    tile: 'cutout' as const,
    tileFit: 1.2,
    tileShadow: 'baked' as const,
    // Same frame split in two, so the dumbbell lifts off its shadow on hover
    layers: [
      {
        src: '/images/work/progressiveperformance_shadow.webp',
        depth: 0.4,
        lift: 'shadow' as const,
        liftOrigin: { x: 41.7, y: 75.7 }
      },
      { src: '/images/work/progressiveperformance_object.webp', depth: 1, lift: 'object' as const }
    ],
    description:
      'Progressive Performance is a Singapore-based performance and fitness company focused on helping individuals achieve their health, strength, and athletic goals through evidence-based coaching, personalised training, and sustainable long-term development. With a results-driven approach, Progressive Performance aims to empower clients to perform at their best, whether for sport, fitness, or everyday life.'
  },
  {
    name: 'MenuBall',
    url: 'https://apps.apple.com/us/app/menuball/id6759548000',
    linkLabel: 'Get it on the App Store',
    image: '/images/work/menuball.webp',
    thumbnail: '/images/work/menuball_cutout.webp',
    shareImage: '/images/work/menuball_cutout.png',
    tile: 'cutout' as const,
    tileFit: 1.1,
    description:
      'A tiny macOS menu bar app for those moments when you just need something to fidget with. Click once and a physics ball drops onto your desktop. Drag it, toss it, bounce it around. Free on the Mac App Store.',
    handAnnotation: {
      note: `great for boring meetings`,
      srText: 'great for boring meetings',
      visibility: 'always',
      direction: 'sw',
      anchor: { x: 'right', y: 'top', offsetX: -24, offsetY: -16 },
      labelMaxWidth: 200
    } satisfies WorkHandAnnotation
  },
  {
    name: 'Pulse',
    url: 'https://apps.apple.com/app/pulse-alarm/id6795580583',
    linkLabel: 'Get it on the App Store',
    image: '/images/work/pulse.jpg',
    thumbnail: '/images/work/pulse_cutout.webp',
    shareImage: '/images/work/pulse_cutout.png',
    tile: 'cutout' as const,
    description:
      'A personal safety alarm for iPhone. When it fires, Pulse asks if you are okay. Miss the check-in and your Safety Circle of trusted contacts gets a private push. No location tracking. Not an emergency service. Free on the App Store.'
  },
  {
    name: 'Daydoodle',
    url: '/application/daydoodle',
    linkLabel: 'See Daydoodle',
    image: '/images/work/daydoodle.jpg',
    thumbnail: '/images/work/daydoodle_cutout.webp',
    shareImage: '/images/work/daydoodle_cutout.png',
    tile: 'cutout' as const,
    description:
      'A photo diary for iPhone that keeps your days on one long pen line. Add a photo and it becomes a small doodle, standing on the day it happened. Turn the line into a calendar, a poster, or a film where the whole year draws itself. Free on the App Store.'
  },
  {
    name: 'Meowtop',
    url: 'https://meowtop.app',
    linkLabel: 'See Meowtop',
    image: '/images/work/meowtop.jpg',
    thumbnail: '/images/work/meowtop_cutout.webp',
    shareImage: '/images/work/meowtop_cutout.png',
    tile: 'cutout' as const,
    tileShadow: 'baked' as const,
    description:
      'A lifelike cat for your Mac. It strolls along the bottom of your screen, leaps onto your windows, washes its paws, naps, and looks up to ask for pets. Wave the pointer and it pounces. Built in Swift and Metal, fur included. Coming soon to the Mac App Store.'
  },
  {
    name: 'snell-glass',
    url: '/snell-glass',
    linkLabel: 'Try the live demo',
    image: '/images/work/snell-glass.jpg',
    thumbnail: '/images/work/snell-glass.webp',
    shareImage: '/images/work/snell-glass.jpg',
    description:
      "An open-source liquid glass library for the web, on npm as snell-glass. Instead of a blur, it bends what's behind it the way real glass does: Snell's-law refraction through a curved edge, rainbow dispersion and a rim light that follows the pointer. It works over content that moves, in every browser with WebGL2, Safari included, for React or plain JavaScript."
  }
];

export { WORK_HISTORY };
