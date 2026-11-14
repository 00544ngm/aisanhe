// Content dictionary.
//
// Recovered from the site's own bundle (chunk 86766, i18n module 30708) and
// cross-checked against the server-rendered DOM captured during recon.
// Both languages are transcribed verbatim from the shipped dictionary.

export type NavItem = { label: string; href: string };
export type NavGroup = { category: string; iconKey: string; items: NavItem[] };
export type ModelCard = { name: string; iconKey: string; preview: string; previewType: 'video' };

const MODEL_CARDS: ModelCard[] = [
  { name: 'Nano Banana 2', iconKey: 'nano-banana', preview: '/media/models/NanoBanana.webm', previewType: 'video' },
  { name: 'Veo 3', iconKey: 'veo', preview: '/media/models/Veo3Flow.webm', previewType: 'video' },
  { name: 'Seedream 5', iconKey: 'seedream', preview: '/media/models/Seedream.webm', previewType: 'video' },
  { name: 'Kling 3', iconKey: 'kling', preview: '/media/models/Kling.webm', previewType: 'video' },
  { name: 'Flux 2', iconKey: 'flux', preview: '/media/models/Flux2.webm', previewType: 'video' },
  { name: 'ElevenLabs', iconKey: 'elevenlabs', preview: '/media/models/Elevenlabs.webm', previewType: 'video' },
  { name: 'Runway Gen 4.5', iconKey: 'runway', preview: '/media/models/Runway.webm', previewType: 'video' },
  { name: 'Wan', iconKey: 'wan', preview: '/media/models/Wan.webm', previewType: 'video' },
  { name: 'Minimax', iconKey: 'minimax', preview: '/media/models/MiniMax.webm', previewType: 'video' },
];

const ZH_CREATIVE: NavGroup[] = [
  {
    category: '图像', iconKey: 'image', items: [
      { label: 'AI 图像生成', href: '/generate?type=image' },
      { label: '素材库', href: '/assets' },
    ],
  },
  {
    category: '视频', iconKey: 'video', items: [
      { label: 'AI 视频生成', href: '/generate?type=video' },
      { label: '图生视频', href: '/generate?type=video&intent=image-to-video' },
      { label: '文生视频', href: '/generate?type=video&intent=text-to-video' },
      { label: '历史作品', href: '/history' },
    ],
  },
  {
    category: '音频', iconKey: 'audio', items: [
      { label: '音效生成', href: '/generate?type=audio' },
      { label: '音乐生成', href: '/generate?type=audio' },
    ],
  },
  {
    category: '工作流', iconKey: 'tools', items: [
      { label: '工作台', href: '/workspace' },
      { label: '画布', href: '/canvas' },
      { label: '全部工具', href: '/tools' },
      { label: 'API 接入', href: '/api-access' },
      { label: '控制台', href: '/console' },
    ],
  },
];

const ZH_ASSETS: NavGroup[] = [
  {
    category: '素材', iconKey: 'stock', items: [
      { label: '全部素材', href: '/assets' },
      { label: '社区作品', href: '/explore' },
      { label: '我的历史', href: '/history' },
      { label: '设置', href: '/settings' },
    ],
  },
];

const ZH_RESOURCES: NavGroup[] = [
  {
    category: '资源', iconKey: 'resources', items: [
      { label: '帮助中心', href: '/help' },
      { label: 'API 接入申请', href: '/api-access' },
      { label: 'API 文档', href: '/api-docs' },
      { label: '价格', href: '/pricing' },
      { label: '关于我们', href: '/about' },
      { label: '博客', href: '/blog' },
    ],
  },
];

const EN_CREATIVE: NavGroup[] = [
  {
    category: 'Image', iconKey: 'image', items: [
      { label: 'AI image generation', href: '/generate?type=image' },
      { label: 'Assets', href: '/assets' },
    ],
  },
  {
    category: 'Video', iconKey: 'video', items: [
      { label: 'AI video generation', href: '/generate?type=video' },
      { label: 'Image to video', href: '/generate?type=video&intent=image-to-video' },
      { label: 'Text to video', href: '/generate?type=video&intent=text-to-video' },
      { label: 'History', href: '/history' },
    ],
  },
  {
    category: 'Audio', iconKey: 'audio', items: [
      { label: 'Sound effects', href: '/generate?type=audio' },
      { label: 'Music generation', href: '/generate?type=audio' },
    ],
  },
  {
    category: 'Workflow', iconKey: 'tools', items: [
      { label: 'Workspace', href: '/workspace' },
      { label: 'Canvas', href: '/canvas' },
      { label: 'All tools', href: '/tools' },
      { label: 'API access', href: '/api-access' },
      { label: 'Console', href: '/console' },
    ],
  },
];

const EN_ASSETS: NavGroup[] = [
  {
    category: 'Assets', iconKey: 'stock', items: [
      { label: 'All assets', href: '/assets' },
      { label: 'Community works', href: '/explore' },
      { label: 'My history', href: '/history' },
      { label: 'Settings', href: '/settings' },
    ],
  },
];

const EN_RESOURCES: NavGroup[] = [
  {
    category: 'Resources', iconKey: 'resources', items: [
      { label: 'Help center', href: '/help' },
      { label: 'Apply for API access', href: '/api-access' },
      { label: 'API docs', href: '/api-docs' },
      { label: 'Pricing', href: '/pricing' },
      { label: 'About', href: '/about' },
      { label: 'Blog', href: '/blog' },
    ],
  },
];

export const COMPANY_LOGOS = [
  { name: 'coca-cola', src: '/media/logos/coca-cola.svg', width: 168, height: 40 },
  { name: 'ogilvy', src: '/media/logos/ogilvy.svg', width: 150, height: 40 },
  { name: 'rga', src: '/media/logos/rga.svg', width: 96, height: 40 },
  { name: 'wonder', src: '/media/logos/wonder.svg', width: 215, height: 40 },
  { name: 'guess', src: '/media/logos/guess.svg', width: 202, height: 40 },
  { name: 'deliveryhero', src: '/media/logos/deliveryhero.svg', width: 250, height: 40 },
  { name: 'nu-bank', src: '/media/logos/nu-bank.svg', width: 110, height: 40 },
];

export const DICT = {
  English: {
    header: {
      brand: 'Sanhe AI',
      homeAria: 'Sanhe AI home',
      search: 'Search or create',
      workspace: 'Open workspace',
      login: 'Log in',
      register: 'Free signup',
      menuToggle: 'Toggle menu',
      secondaryLinks: [{ label: 'Pricing', href: '/pricing' }],
      dropdowns: {
        creative: {
          label: 'Creative suite',
          groups: EN_CREATIVE,
          footer: { label: 'Open Sanhe AI workspace', href: '/workspace' },
        },
        resources: { label: 'Resources', groups: [...EN_ASSETS, ...EN_RESOURCES] },
      },
      navPrimary: [
        { label: 'Creative suite', items: EN_CREATIVE.flatMap((g) => g.items) },
        { label: 'Assets', items: EN_ASSETS[0].items },
        { label: 'Resources', items: EN_RESOURCES[0].items },
      ],
    },
    hero: {
      pill: 'The AI video platform',
      learn: 'Explore capabilities',
      title: 'Turn an idea into your next AI video',
      description:
        'Describe a shot or upload a reference image. Choose a video model, generate, and keep your results in one workspace.',
      signup: 'Start creating',
      signupHint: 'Free account · Generation uses Flight Coins',
      login: 'Log in',
      workspaceCta: 'Go to workspace',
      trust: 'Sanhe AI helps creators, studios, and teams produce visual content faster',
      proof: {
        label: 'See what you can make before you sign up',
        assurances: [
          { label: 'Free account', href: '/login?tab=register' },
          { label: 'Usage-based pricing', href: '/pricing' },
          { label: 'Browse creative work', href: '/explore' },
        ],
        promptLabel: 'Your first shot starts with a sentence',
        prompt:
          'A lone traveler on a beach at sunset, golden light on the waves, a slow cinematic camera move.',
        create: 'Create free account',
        createAuthed: 'Continue to video generator',
        createHint: 'Your prompt continues after signup. Generation uses Flight Coins.',
        createHintAuthed: 'Choose a model and review the price before generating.',
        pricingCta: 'See model prices',
        sampleLabel: 'See the video style',
        sampleDescription:
          'Play this existing 8-second visual reference. It is separate from the editable prompt; your own shot is created in the generator.',
        videoError:
          'The sample could not be played. You can still browse creative work or start with your prompt.',
        workflowLabel: 'Build on your first video',
        workflowCta: 'Explore the creative canvas',
        workflowImage: 'Visual canvas interface example',
        workflowFallback: 'Open the canvas to explore creative workflows',
        modelLabel: 'Leading video models, one workspace',
        modelCta: 'Explore models',
      },
      tags: ['Text to video', 'Image to video', 'Character consistency', 'Camera control', 'Upscaling',
        'Batch creation', 'Creative storyboards', 'Brand assets', 'Asset management', 'Team collaboration'],
      logos: COMPANY_LOGOS,
    },
    create: {
      title: 'Create anything from one workspace',
      description:
        'From image, video, audio, and workflow tools, Sanhe AI puts everyday creative work in one workspace.',
      cta: 'Open workspace',
      tabs: [
        {
          id: 'video',
          label: 'Video',
          description: 'Start from prompts, images, or storyboards to generate controllable AI shots.',
          video: '/media/originals/video-1.webm',
          subPills: [
            { label: 'Video generation', description: 'Use leading video models to create shots quickly.' },
            { label: 'Video extension', description: 'Extend shots, keep characters consistent, and add motion.' },
          ],
        },
      ],
    },
    models: {
      title: 'Access leading AI generation models',
      description:
        'Sanhe AI keeps model selection, generation tasks, and asset management in one direct workflow.',
      cards: MODEL_CARDS,
    },
    scale: {
      title: 'Generate quickly, then scale workflows',
      description: 'Sanhe AI works for one-off creation and for ongoing team production.',
      toolTitle: 'Common tools ready out of the box',
      toolDescription: 'Image, video, audio, and asset management are available from one entry point.',
      workflowTitle: 'Put the full creative process on one canvas',
      workflowDescription:
        'Combine models, assets, and prompts in the Sanhe AI workspace to make complex flows reusable.',
      workflowCta: 'Explore workspace',
      managementTitle: 'Assets, work, and teams managed together',
      managementDescription:
        'After login, generation history, assets, and project context are preserved so the next session can continue immediately.',
      reuseTitle: 'Reuse creative workflows',
      reuseDescription: 'Save reliable prompts, references, and model settings so teammates can reuse them quickly.',
    },
    tools: {
      title: 'Pick a tool and start creating',
      description: 'Generate, edit, upscale, and manage assets from the same row of Sanhe AI entry points.',
      allTools: 'All tools',
      cards: [
        { label: 'Video generator', image: '/media/usecases/filmmaking-preview.webp', href: '/generate' },
        { label: 'Upscaler', image: '/media/tools/image-generator.webp', href: '/tools' },
        { label: 'Image editor', image: '/media/tools/edit-image.webp', href: '/tools' },
        { label: 'Background remover', image: '/media/tools/bg-remover.webp', href: '/tools' },
        { label: 'Voice generator', image: '/media/tools/voice-generator.webp', href: '/tools' },
        { label: 'Camera control', image: '/media/tools/change-camera.webp', href: '/workspace' },
      ],
    },
    useCases: {
      title: 'From product shots to campaign videos',
      description:
        'Sanhe AI supports advertising, ecommerce, brand content, and film storyboards so every use case can move into production faster.',
      cards: [
        { title: 'Ad videos', description: 'Generate campaign assets, product shots, and social variants faster.', media: { type: 'image', src: '/media/usecases/advertising.webp' } },
        { title: 'Product visuals', description: 'Create consistent product imagery without booking a studio.', media: { type: 'image', src: '/media/usecases/product-shots.webp' } },
        { title: 'Brand content', description: 'Extend one visual direction across posters, videos, and campaign assets.', media: { type: 'image', src: '/media/usecases/brand-campaign.webp' } },
        { title: 'Film storyboards', description: 'Move from concept to shot preview inside one platform.', media: { type: 'video', src: '/media/usecases/filmmaking.webm', poster: '/media/usecases/filmmaking-preview.webp' } },
      ],
    },
    originals: {
      title: 'Made with Sanhe AI',
      description: 'Real creative scenarios showing the path from idea to shot to preview.',
      more: 'View more cases',
      slideLabel: 'Go to case',
      cards: [
        { title: 'City launch teaser', subtitle: 'Sanhe AI case', description: 'A hybrid workflow for product concepting, shot generation, and style consistency.', video: '/media/originals/video-2.webm', poster: '/media/originals/preview-2.webp' },
        { title: 'Character concept short', subtitle: 'Sanhe AI case', description: 'A storyboard built around character consistency to validate pacing quickly.', video: '/media/originals/video-1.webm', poster: '/media/originals/preview-1.webp' },
        { title: 'Future workshop', subtitle: 'Sanhe AI case', description: 'Reference images, prompts, and video models combined into one visual experiment.', video: '/media/originals/video-3.webm', poster: '/media/originals/preview-3.webp' },
      ],
    },
    team: {
      title: 'Sanhe AI supports solo creators and team production',
      featureTitle: 'Core capabilities for teams',
      featureDescription: 'Accounts, Flight Coins, and asset management build on the current Sanhe AI app.',
      usageDemoNotice: 'Team usage preview · Names and amounts are demo data',
      plans: [
        { name: 'Creator plan', description: 'For individual creators and small teams. Buy video Flight Coins as needed and test leading AI models quickly.', cta: { label: 'View pricing', href: '/pricing' } },
        { name: 'Teams and enterprise', description: 'For commercial teams that need collaboration, asset management, permissions, and reliable output.', cta: { label: 'Contact support', href: '/help' } },
      ],
      bigFeatures: [
        { title: 'Put leading AI tools in one place', description: 'One entry point for tools, assets, and generation history, with less switching between platforms.', image: '/media/teams/ai-tools.webp' },
        { title: 'Flexible Flight Coins for multi-person teams', description: 'Team members can share workflows and assets while tracking cost by real generation usage.', image: '/media/teams/unlimited-users.webp' },
      ],
      features: [
        { title: 'Accounts and permissions', description: 'Login, registration, profiles, and console controls use the existing Sanhe AI account system.' },
        { title: 'Generation history', description: 'After login, the workspace keeps historical work and assets together.' },
        { title: 'Usage-based billing', description: "Each generation is charged at the selected model's Flight-Coin price — simple, transparent, and easy to scale." },
        { title: 'Asset management', description: 'Generated assets can be saved to a personal library for reuse.' },
        { title: 'Management console', description: 'Admins keep managing users, models, and configuration through the console.' },
        { title: 'Commercial delivery', description: 'Designed for ads, short dramas, product showcases, and brand workflows.' },
      ],
      testimonials: [
        { quote: 'From storyboard to preview, Sanhe AI helps us validate creative direction faster.', name: 'Creative director', role: 'Brand content team', logo: '/media/logos/rga.svg' },
        { quote: 'After login, generation history, assets, and task status all continue in one workspace.', name: 'Video operator', role: 'Short-video team', logo: '/media/logos/deliveryhero.svg' },
        { quote: 'With Flight Coins, models, and console configuration connected, team production is more stable than using separate tools.', name: 'Growth lead', role: 'Commercial projects', logo: '/media/logos/ogilvy.svg' },
      ],
    },
    faq: {
      title: 'Frequently asked questions about Sanhe AI',
      support: 'Contact support',
      items: [
        { question: 'Do I need an account to use Sanhe AI?', answer: 'You can browse the homepage and public pages without logging in. Generation, history, assets, and Flight Coins require login or registration.' },
        { question: 'Are accounts and video generation free?', answer: 'Creating an account is free. Video generation uses Flight Coins based on the model and generation settings. Check the pricing page before you start.' },
        { question: 'Where do users go after login?', answer: "Your workspace contains creative tools, generation history, and assets. If you start from the homepage's shot example, your prompt carries over to the video generator." },
        { question: 'What creative capabilities are available now?', answer: 'Generate videos from text or reference images, or create images and audio. Open the workspace to see available models, creative tools, and your asset library.' },
        { question: 'How should teams or businesses start?', answer: 'Register an account first, then use pricing or help to configure Flight Coins and management needs.' },
      ],
    },
    cta: { title: 'Create your next video', signup: 'Start creating', workspaceCta: 'Go to workspace' },
    cookie: {
      aria: 'Sanhe AI cookie preferences',
      text: 'Sanhe AI uses only essential cookies to keep login, registration, and creation flows working. Learn more in our ',
      policy: 'Cookie policy',
      accept: 'Got it',
      close: 'Close Sanhe AI cookie notice',
    },
    footer: {
      description: 'Sanhe AI is an AI video generation platform for creators and teams, turning ideas into finished work faster.',
      languageLabel: 'Select footer language',
      tagline: 'Move imagination into motion',
      rightsName: 'Sanhe AI',
      allRightsReserved: 'All rights reserved.',
      columns: [
        { heading: 'Product', links: [{ label: 'Workspace', href: '/workspace' }, { label: 'AI video generation', href: '/generate' }, { label: 'Assets', href: '/assets' }, { label: 'Creative tools', href: '/tools' }, { label: 'Explore works', href: '/explore' }, { label: 'Apply for API access', href: '/api-access' }, { label: 'API docs', href: '/api-docs' }] },
        { heading: 'Get started', links: [{ label: 'Log in', href: '/login' }, { label: 'Sign up', href: '/login?tab=register' }, { label: 'Pricing', href: '/pricing' }, { label: 'Help center', href: '/help' }, { label: 'History', href: '/history' }, { label: 'Account settings', href: '/settings' }] },
        { heading: 'Company', links: [{ label: 'About', href: '/about' }, { label: 'Blog', href: '/blog' }, { label: 'Open platform', href: '/api-docs' }, { label: 'API access', href: '/api-access' }, { label: 'Console', href: '/console' }] },
        { heading: 'Resources', links: [{ label: 'Creative cases', href: '/explore' }, { label: 'Canvas', href: '/workspace' }, { label: 'All tools', href: '/tools' }, { label: 'Support', href: '/help' }] },
      ],
    },
  },

  中文: {
    header: {
      brand: 'SanHe AI',
      homeAria: 'SanHe AI首页',
      search: '搜索或创建',
      workspace: '进入工作台',
      login: '登录',
      register: '免费注册',
      menuToggle: '切换菜单',
      secondaryLinks: [{ label: '价格', href: '/pricing' }],
      dropdowns: {
        creative: {
          label: '创意套件',
          groups: ZH_CREATIVE,
          footer: { label: '进入SanHe AI工作台', href: '/workspace' },
        },
        resources: { label: '资源', groups: [...ZH_ASSETS, ...ZH_RESOURCES] },
      },
      navPrimary: [
        { label: '创意套件', items: ZH_CREATIVE.flatMap((g) => g.items) },
        { label: '素材', items: ZH_ASSETS[0].items },
        { label: '资源', items: ZH_RESOURCES[0].items },
      ],
    },
    hero: {
      pill: 'SanHe AI 视频创作平台',
      learn: '了解能力',
      title: '用一句话，创作你的 AI 视频',
      description: '写下镜头描述或上传参考图，选择视频模型开始生成。作品和生成记录都留在同一个工作台。',
      signup: '开始创作',
      signupHint: '注册免费 · 生成按模型消耗飞币',
      login: '登录',
      workspaceCta: '前往工作台',
      trust: 'SanHe AI 支持创作者、工作室和商业团队快速完成视觉内容生产',
      proof: {
        label: '先看创作效果，再开始你的第一段视频',
        assurances: [
          { label: '免费注册账号', href: '/login?tab=register' },
          { label: '按模型明码计费', href: '/pricing' },
          { label: '公开作品可浏览', href: '/explore' },
        ],
        promptLabel: '你的第一个镜头，从一句话开始',
        prompt: '一位旅人站在日落时的海边，金色阳光洒在海浪上，镜头缓缓推进，电影质感。',
        create: '免费注册，开始创作',
        createAuthed: '带着提示词进入视频生成',
        createHint: '注册后继续使用这段提示词，生成按模型消耗飞币。',
        createHintAuthed: '进入后选择模型，确认价格再生成。',
        pricingCta: '查看模型价格',
        sampleLabel: '先看看视频画面风格',
        sampleDescription: '播放已有的 8 秒视觉参考。它与输入框中的提示词独立；你的镜头将在生成页创建。',
        videoError: '示例暂时无法播放，你仍可浏览公开作品，或带着提示词开始创作。',
        workflowLabel: '从第一段视频，到完整工作流',
        workflowCta: '看看创作画布',
        workflowImage: '可视化创作画布界面示例',
        workflowFallback: '打开画布，了解可复用的创作工作流',
        modelLabel: '主流视频模型，一个工作台',
        modelCta: '了解模型',
      },
      tags: ['文生视频', '图生视频', '角色一致', '镜头控制', '高清放大', '批量出片', '创意分镜', '品牌物料', '素材管理', '团队协作'],
      logos: COMPANY_LOGOS,
    },
    create: {
      title: '一个入口，完成完整创作',
      description: '从图像、视频、音频到工作流，SanHe AI把常用创作能力放到同一个工作台。',
      cta: '进入工作台',
      tabs: [
        {
          id: 'video',
          label: '视频',
          description: '从提示词、图片或分镜开始，生成可控的 AI 视频镜头。',
          video: '/media/originals/video-1.webm',
          subPills: [
            { label: '视频生成', description: '接入主流视频模型，快速生成镜头。' },
            { label: '视频续写', description: '延展镜头、统一角色、补充动作。' },
          ],
        },
      ],
    },
    models: {
      title: '聚合主流 AI 生成模型',
      description: 'SanHe AI把模型选择、生成任务和资产管理放在一起，让创作流程更直接。',
      cards: MODEL_CARDS,
    },
    scale: {
      title: '先快速出片， 再沉淀工作流',
      description: 'SanHe AI既适合单次生成，也能支撑团队持续生产视觉内容。',
      toolTitle: '常用工具开箱即用',
      toolDescription: '图像、视频、音频和素材管理集中在一个入口，打开就能开始创作。',
      workflowTitle: '把完整创作流程放到一个画布里',
      workflowDescription: '在SanHe AI工作台里组合模型、素材和提示词，把复杂流程变成可复用链路。',
      workflowCta: '了解工作台',
      managementTitle: '素材、作品和团队集中管理',
      managementDescription: '登录后保留生成记录、素材和项目上下文，下一次创作可以直接接上。',
      reuseTitle: '一键复用创作流程',
      reuseDescription: '把稳定提示词、参考图和模型设置沉淀下来，团队成员可以快速复用。',
    },
    tools: {
      title: '选择工具，开始创作',
      description: '生成、编辑、放大和管理素材，SanHe AI把常用入口放在同一排。',
      allTools: '全部工具',
      cards: [
        { label: '视频生成', image: '/media/usecases/filmmaking-preview.webp', href: '/generate' },
        { label: '高清放大', image: '/media/tools/image-generator.webp', href: '/tools' },
        { label: '图像编辑', image: '/media/tools/edit-image.webp', href: '/tools' },
        { label: '去除背景', image: '/media/tools/bg-remover.webp', href: '/tools' },
        { label: '声音生成', image: '/media/tools/voice-generator.webp', href: '/tools' },
        { label: '镜头控制', image: '/media/tools/change-camera.webp', href: '/workspace' },
      ],
    },
    useCases: {
      title: '从产品镜头到传播短片',
      description: 'SanHe AI覆盖广告、电商、品牌内容和影视分镜，让不同场景都能快速进入制作。',
      cards: [
        { title: '广告短片', description: '快速生成投放素材、产品镜头和社媒版本。', media: { type: 'image', src: '/media/usecases/advertising.webp' } },
        { title: '产品展示', description: '不搭影棚，也能获得质感稳定的商品视觉。', media: { type: 'image', src: '/media/usecases/product-shots.webp' } },
        { title: '品牌内容', description: '把统一风格扩展到海报、视频和活动物料。', media: { type: 'image', src: '/media/usecases/brand-campaign.webp' } },
        { title: '影视分镜', description: '从创意到镜头预演，在同一个平台完成。', media: { type: 'video', src: '/media/usecases/filmmaking.webm', poster: '/media/usecases/filmmaking-preview.webp' } },
      ],
    },
    originals: {
      title: '用SanHe AI创作',
      description: '用真实创作场景展示从灵感、镜头到成片预览的完整路径。',
      more: '查看更多案例',
      slideLabel: '切换到案例',
      cards: [
        { title: '城市新品预告片', subtitle: 'SanHe AI 案例', description: '用混合工作流完成产品概念、镜头生成和质感统一。', video: '/media/originals/video-2.webm', poster: '/media/originals/preview-2.webp' },
        { title: '角色概念短片', subtitle: 'SanHe AI 案例', description: '围绕角色一致性搭建分镜，快速验证故事节奏。', video: '/media/originals/video-1.webm', poster: '/media/originals/preview-1.webp' },
        { title: '未来工坊', subtitle: 'SanHe AI 案例', description: '将参考图、提示词和视频模型组合成完整视觉实验。', video: '/media/originals/video-3.webm', poster: '/media/originals/preview-3.webp' },
      ],
    },
    team: {
      title: 'SanHe AI支持个人创作，也支持团队规模化生产',
      featureTitle: '为团队准备的核心能力',
      featureDescription: '从账号、额度到素材管理，沿用当前SanHe AI应用能力。',
      usageDemoNotice: '团队用量界面示意 · 姓名和额度均为演示数据',
      plans: [
        { name: '创作者套餐', description: '适合个人创作者和小团队。按需购买视频额度，快速体验主流 AI 生成能力。', cta: { label: '查看价格', href: '/pricing' } },
        { name: '团队与企业', description: '适合需要成员协作、资产管理、权限控制和稳定产能的商业团队。', cta: { label: '联系支持', href: '/help' } },
      ],
      bigFeatures: [
        { title: '把主流 AI 工具放在一个地方', description: '统一入口、统一资产、统一生成记录，减少在多个平台之间来回切换。', image: '/media/teams/ai-tools.webp' },
        { title: '灵活额度，支持多人创作', description: '团队成员可以共享流程和素材，按实际生成消耗管理成本。', image: '/media/teams/unlimited-users.webp' },
      ],
      features: [
        { title: '账号与权限', description: '登录、注册、用户资料和管理后台都接入现有SanHe AI账号体系。' },
        { title: '生成记录', description: '登录后进入工作台，统一查看历史作品和素材。' },
        { title: '按量计费', description: '每次生成按所选模型的元宝单价扣费，简单透明。' },
        { title: '素材管理', description: '生成资产可以沉淀到个人素材库，方便复用。' },
        { title: '管理控制台', description: '管理员继续通过控制台管理用户、模型和配置。' },
        { title: '商业交付', description: '适合广告、短剧、产品展示和品牌内容工作流。' },
      ],
      testimonials: [
        { quote: '从分镜到成片预览，SanHe AI让我们能更快验证创意方向。', name: '创意导演', role: '品牌内容团队', logo: '/media/logos/rga.svg' },
        { quote: '登录后就能继续上次的生成记录，素材和任务状态都集中在一个工作台。', name: '视频运营', role: '短视频团队', logo: '/media/logos/deliveryhero.svg' },
        { quote: '额度、模型和后台配置打通后，团队协作比单独使用工具更稳定。', name: '增长负责人', role: '商业项目组', logo: '/media/logos/ogilvy.svg' },
      ],
    },
    faq: {
      title: '关于SanHe AI的常见问题',
      support: '联系支持',
      items: [
        { question: 'SanHe AI需要注册后才能使用吗？', answer: '浏览首页和部分公开页面不需要登录。开始生成、查看历史、管理素材和购买额度需要登录或注册。' },
        { question: '注册账号和生成视频都免费吗？', answer: '注册账号免费。生成视频会按所选模型和生成设置消耗飞币，你可以先在价格页查看计费方式。' },
        { question: '登录后会去哪里？', answer: '进入工作台后，你可以选择创作工具、查看生成记录和管理素材。从首页镜头示例开始时，提示词会带到视频生成页。' },
        { question: '现在支持哪些创作能力？', answer: '你可以用文字或参考图生成视频，也可以创作图像和音频。打开工作台即可查看当前可用模型、创作工具和素材库。' },
        { question: '团队或企业怎么使用？', answer: '可以先注册账号体验，再通过价格页或帮助入口联系支持，按实际额度和管理需求配置。' },
      ],
    },
    cta: { title: '开始创作你的下一段视频', signup: '开始创作', workspaceCta: '前往工作台' },
    cookie: {
      aria: 'SanHe AI Cookie 偏好',
      text: 'SanHe AI 仅使用保障登录、注册和创作流程所必需的 cookie。了解更多请见我们的',
      policy: 'Cookie 政策',
      accept: '知道了',
      close: '关闭SanHe AI Cookie 提示',
    },
    footer: {
      description: 'SanHe AI是面向创作者和团队的 AI 视频生成平台，让想象更快变成作品。',
      languageLabel: '选择页脚语言',
      tagline: '让想象，动起来',
      rightsName: 'SanHe AI',
      allRightsReserved: '保留所有权利。',
      columns: [
        { heading: '产品', links: [{ label: '工作台', href: '/workspace' }, { label: 'AI 视频生成', href: '/generate' }, { label: '素材库', href: '/assets' }, { label: '创作工具', href: '/tools' }, { label: '探索作品', href: '/explore' }, { label: 'API 接入申请', href: '/api-access' }, { label: 'API 文档', href: '/api-docs' }] },
        { heading: '开始使用', links: [{ label: '登录', href: '/login' }, { label: '注册', href: '/login?tab=register' }, { label: '价格', href: '/pricing' }, { label: '帮助中心', href: '/help' }, { label: '历史记录', href: '/history' }, { label: '账号设置', href: '/settings' }] },
        { heading: '公司', links: [{ label: '关于我们', href: '/about' }, { label: '技术博客', href: '/blog' }, { label: '开放平台', href: '/api-docs' }, { label: 'API 接入', href: '/api-access' }, { label: '控制台', href: '/console' }] },
        { heading: '资源', links: [{ label: '创意案例', href: '/explore' }, { label: '画布', href: '/workspace' }, { label: '全部工具', href: '/tools' }, { label: '支持', href: '/help' }] },
      ],
    },
  },
} as const;

export type Lang = keyof typeof DICT;
export type SiteDict = (typeof DICT)[Lang];
