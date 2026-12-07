import { createApp } from 'vue'
import { createPinia } from 'pinia'
import PerformanceDemoApp from '@/views/performance/PerformanceDemoApp.vue'
import '@/styles.css'
import '@/performance/demo.css'
createApp(PerformanceDemoApp).use(createPinia()).mount('#app')
