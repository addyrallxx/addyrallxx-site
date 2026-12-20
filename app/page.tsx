import { Hero } from "@/components/sections/hero";
import { WorkCarousel } from "@/components/work/work-carousel";
import { OtherThings } from "@/components/sections/other-things";
import { AlongsideSchool } from "@/components/sections/alongside-school";
import { Tools } from "@/components/sections/tools";
import { ServicesViewer } from "@/components/services/services-viewer";
import { Taste } from "@/components/sections/taste";
import { Method } from "@/components/sections/method";
import { Info } from "@/components/sections/info";
import { E92 } from "@/components/sections/e92";
import { Questions } from "@/components/sections/questions";
import { Contact } from "@/components/sections/contact";
import { HomeMotion } from "@/components/home-motion";
import { KineticMarquee } from "@/components/ui/kinetic-marquee";
import { Journey } from "@/components/sections/journey";

export default function Home() {
  return <main id="main"><HomeMotion /><Hero /><div id="work"><WorkCarousel /></div><KineticMarquee /><OtherThings /><Journey /><AlongsideSchool /><Taste /><Tools /><div id="services"><ServicesViewer /></div><Method /><Info /><KineticMarquee cities /><E92 /><Questions /><Contact /></main>;
}
