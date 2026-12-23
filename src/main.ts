import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from './App.vue'
import { createRoom, roomKey } from './app/player'
import { useCatalogStore } from './stores/catalog'
import 'virtual:uno.css'
import './styles/home.css'
import './styles/scene.css'
import './styles/gallery.css'

function bootstrap() {
  const pinia = createPinia()
  const catalog = useCatalogStore(pinia)
  // 首屏渲染期间并行请求曲库。挂载前不 await，确保恢复监听在异步响应之前就绪。
  if (import.meta.env.DEV && import.meta.env.MODE === 'fixture')
    void import('../tests/fixtures/catalog').then(({ fixtureTracks }) => catalog.refresh(fixtureTracks))
  else
    void catalog.refresh()
  const room = createRoom(catalog)
  const app = createApp(App).use(pinia).provide(roomKey, room)
  app.onUnmount(() => {
    catalog.$dispose()
    room.dispose()
  })
  app.mount('#app')
  if (import.meta.hot)
    import.meta.hot.dispose(() => app.unmount())
}
bootstrap()
