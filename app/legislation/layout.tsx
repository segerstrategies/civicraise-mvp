import LegislationTabs from '@/components/LegislationTabs';
export default function LegislationLayout({children}:{children:React.ReactNode}){
 return <div className="legislation-workspace"><LegislationTabs/>{children}</div>;
}
