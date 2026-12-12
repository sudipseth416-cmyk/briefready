import type { Project, StudioDraft } from './types'

export const workspaceProfile = {
  name: 'Alex Kim',
  initials: 'AK',
  email: 'alex@studio.co',
  role: 'Freelancer workspace',
}

export const navItems = [
  { label: 'Overview', icon: 'LayoutDashboard' },
  { label: 'Projects', icon: 'FolderKanban' },
  { label: 'Messages', icon: 'Send' },
  { label: 'Clarifications', icon: 'MessageCircleQuestion' },
  { label: 'Approvals', icon: 'CircleCheck' },
]

export const starterRequest = 'Build a modern website for my clothing business quickly. It should have product pages and allow customers to contact us. Make it look professional.'

export const initialProjects: Project[] = [
  {
    id: 'proj-northline',
    title: 'Northline Studio',
    client: 'Maya Chen',
    type: 'Brand website',
    status: 'Awaiting clarification',
    updatedAt: 'Today, 10:42 AM',
    completion: 72,
    color: '#e6cbbb',
    originalRequest: starterRequest,
    requirements: [
      { id: 'r1', text: 'A website for the clothing business', classification: 'Confirmed', sourceQuote: 'website for my clothing business', detail: 'The client explicitly requested a website for the clothing business.', approved: true },
      { id: 'r2', text: 'Product pages', classification: 'Confirmed', sourceQuote: 'It should have product pages', detail: 'Product pages are explicitly part of the request.', approved: true },
      { id: 'r3', text: 'Customers can contact the business', classification: 'Confirmed', sourceQuote: 'allow customers to contact us', detail: 'A contact path is required, but the exact channel is not yet specified.', approved: true },
      { id: 'r4', text: 'Modern and professional visual direction', classification: 'Ambiguous', sourceQuote: 'modern ... professional', detail: 'The desired visual qualities need a reference or a more specific direction.', approved: false },
      { id: 'r5', text: 'Product checkout and payment flow', classification: 'Missing', detail: 'The request does not say whether customers should purchase online.', approved: false },
      { id: 'r6', text: 'A simple product filter by category', classification: 'Suggested', detail: 'A proposed option to make browsing the catalog easier.', approved: false },
    ],
    questions: ['Should visitors be able to purchase products online, or is this a lookbook?', 'Do you have brand references for “modern and professional”?', 'Who will provide product copy and photography?'],
    deliverables: ['Responsive brand website', 'Product listing and detail pages', 'Contact experience', 'Content handoff checklist'],
  },
  {
    id: 'proj-ember',
    title: 'Ember Finance',
    client: 'Jon Bell',
    type: 'Product dashboard',
    status: 'Ready for review',
    updatedAt: 'Yesterday, 4:18 PM',
    completion: 91,
    color: '#cbd9e8',
    originalRequest: 'We need a clear dashboard for our finance team to monitor monthly spend and forecast cash flow.',
    requirements: [
      { id: 'e1', text: 'Finance team dashboard', classification: 'Confirmed', sourceQuote: 'dashboard for our finance team', detail: 'The audience and primary interface are explicit.', approved: true },
      { id: 'e2', text: 'Monitor monthly spend', classification: 'Confirmed', sourceQuote: 'monitor monthly spend', detail: 'Monthly spending visibility is required.', approved: true },
      { id: 'e3', text: 'Forecast cash flow', classification: 'Confirmed', sourceQuote: 'forecast cash flow', detail: 'Cash-flow forecasting is required.', approved: true },
      { id: 'e4', text: 'Finance data source and permissions', classification: 'Missing', detail: 'The source of financial data and access model are not defined.', approved: false },
    ],
    questions: ['Which finance system should provide the source data?', 'Which roles need access to the dashboard?'],
    deliverables: ['Dashboard experience', 'Spend overview', 'Cash-flow forecast view'],
  },
  {
    id: 'proj-moss',
    title: 'Moss & Grain',
    client: 'Priya Nair',
    type: 'Restaurant website',
    status: 'Approved',
    updatedAt: 'Dec 5, 2026',
    completion: 100,
    color: '#d5dec1',
    originalRequest: 'A warm website for our neighborhood restaurant with the menu, story, and a way to reserve a table.',
    requirements: [
      { id: 'm1', text: 'Restaurant website with a warm visual direction', classification: 'Confirmed', sourceQuote: 'warm website for our neighborhood restaurant', detail: 'The client approved the direction and context.', approved: true },
      { id: 'm2', text: 'Menu and restaurant story', classification: 'Confirmed', sourceQuote: 'menu, story', detail: 'Both content areas are required.', approved: true },
      { id: 'm3', text: 'Table reservation experience', classification: 'Confirmed', sourceQuote: 'way to reserve a table', detail: 'A reservation path is required.', approved: true },
    ],
    questions: [],
    deliverables: ['Restaurant website', 'Menu page', 'Reservation handoff'],
  },
]

export const emptyStudioDraft: StudioDraft = {
  projectType: '', projectName: '', organization: '', purpose: '', audience: '', description: '', pages: [], theme: '', mode: 'Light', primaryColor: '#d85d38', features: [], frontend: 'No preference', backend: 'No preference', contentOwner: '', deadline: '', budget: '', notes: '', freelancerEmail: '', clientPhone: '',
}

export const studioTypes = ['Business website', 'Portfolio', 'E-commerce website', 'Web application', 'Dashboard', 'Blog', 'Mobile application', 'Custom project']
export const studioPages = ['Home', 'About', 'Services', 'Products', 'Contact', 'Blog', 'Login', 'Dashboard', 'FAQ']
export const studioFeatures = ['Authentication', 'Search', 'Contact forms', 'Database storage', 'File upload', 'Notifications', 'Analytics', 'Payments', 'Booking', 'API integration']
