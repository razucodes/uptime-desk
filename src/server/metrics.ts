import { Counter, Gauge, Histogram, Registry, collectDefaultMetrics } from 'prom-client'

export const registry = new Registry()
collectDefaultMetrics({ register: registry })

export const checksTotal = new Counter({
  name: 'uptime_checks_total',
  help: 'Checks run, by result',
  labelNames: ['result'],
  registers: [registry],
})

export const checkDuration = new Histogram({
  name: 'uptime_check_duration_seconds',
  help: 'How long monitored sites took to answer',
  buckets: [0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  registers: [registry],
})

export const monitorUp = new Gauge({
  name: 'uptime_monitor_up',
  help: '1 when a monitor is up, 0 when it is down',
  labelNames: ['monitor'],
  registers: [registry],
})
