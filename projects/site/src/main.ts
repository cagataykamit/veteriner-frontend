import { bootstrapApplication } from '@angular/platform-browser';
// Motorun tamamı açılış paketine girmesin diye `@site-engine` yerine dosyanın kendisinden alınır.
import { preventLinkAndImageDrag } from '../../site-engine/src/engine/native-drag';
import { SiteRootComponent } from './app/site-root.component';
import { buildSiteAppConfig } from './app/app.config';
import { isVetFinderPath } from './app/vet-finder/vet-finder-state';

preventLinkAndImageDrag(document);
bootstrapApplication(SiteRootComponent, buildSiteAppConfig({ initialNavigation: !isVetFinderPath(location.pathname) })).catch((err) => console.error(err));
