import { bootstrapApplication } from '@angular/platform-browser';
// Motorun tamamı açılış paketine girmesin diye `@site-engine` yerine dosyanın kendisinden alınır.
import { preventLinkAndImageDrag } from '../projects/site-engine/src/engine/native-drag';
import { appConfig } from './app.config';
import { AppComponent } from './app.component';
import { registerPanelProblemMessages } from './problem-messages';

registerPanelProblemMessages();
preventLinkAndImageDrag(document);
bootstrapApplication(AppComponent, appConfig).catch((err) => console.error(err));
