import 'regenerator-runtime/runtime'
import { createLocalVue, mount } from '@vue/test-utils'

import DruxtWrapper from 'druxt/dist/components/DruxtWrapper.vue'
import DruxtFieldComponent from '../../src/components/DruxtFieldLayoutParagraphs.vue'
import DruxtLayoutParagraph from '../../src/components/DruxtLayoutParagraph.vue'

const localVue = createLocalVue()
localVue.component('DruxtWrapper', DruxtWrapper)
localVue.component('DruxtLayoutParagraph', DruxtLayoutParagraph)
const DruxtEntity = {
  props: { langcode: String, type: String, uuid: String },

  render(h) {
    const { default: slot } = this.$scopedSlots
    const entity = { type: this.type, id: this.uuid, attributes: {} }
    return h('div', slot ? [slot({ entity })] : this.uuid)
  },
}
localVue.component('DruxtEntity', DruxtEntity)

const paragraph = (id, layout_paragraphs) => ({
  type: 'paragraph--test',
  id,
  attributes: { behavior_settings: { layout_paragraphs } },
})

const paragraphs = [
  paragraph('outer', { layout: 'layout_onecol', parent_uuid: '' }),
  paragraph('before', { region: 'content', parent_uuid: 'outer' }),
  paragraph('inner', {
    layout: 'layout_twocol',
    region: 'content',
    parent_uuid: 'outer',
  }),
  paragraph('nested', { region: 'first', parent_uuid: 'inner' }),
  paragraph('after', { region: 'content', parent_uuid: 'outer' }),
]

test('A nested layout renders once, in its region', async () => {
  const wrapper = mount(DruxtFieldComponent, {
    localVue,
    mocks: {
      $fetchState: { pending: false },
      $nuxt: { context: {} },
      $route: { meta: {} },
    },
    propsData: { langcode: 'es', schema: {} },
  })
  await wrapper.setData({ paragraphs })

  const layouts = wrapper.findAllComponents(DruxtLayoutParagraph).wrappers
  expect(layouts.map((o) => o.props('entity'))).toStrictEqual([
    paragraphs[0],
    paragraphs[2],
  ])
  expect(layouts[1].props('langcode')).toBe('es')
  expect(layouts[0].element.contains(layouts[1].element)).toBe(true)
  expect(
    wrapper.findAllComponents(DruxtEntity).wrappers.map((o) => o.props('uuid'))
  ).toStrictEqual(['outer', 'before', 'inner', 'nested', 'after'])
})
