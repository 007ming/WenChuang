Component({
  properties: { pattern: { type: Object, value: {} } },
  methods: { onTap() { this.triggerEvent('tap', { id: this.data.pattern.id }) } }
})
