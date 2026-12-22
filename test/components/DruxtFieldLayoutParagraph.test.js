import 'regenerator-runtime/runtime'
import { createLocalVue, mount } from '@vue/test-utils'

import DruxtFieldComponent from '../../src/components/DruxtFieldLayoutParagraphs.vue'

// Setup local vue instance.
const localVue = createLocalVue()

const mockData = {
  data: [
    {
      attributes: {
        behavior_settings: {
          layout_paragraphs: {
            layout: 'twocol',
          },
        },
      },
      type: 'paragraph--layout_paragraphs',
      id: 'test-layout',
    },
    {
      attributes: {
        behavior_settings: {
          layout_paragraphs: {
            parent_uuid: 'test-layout',
          },
        },
      },
      type: 'paragraph--text',
      id: 'test-child',
    },
    {
      attributes: {
        behavior_settings: {
          layout_paragraphs: {
            layout: '',
            parent_uuid: '',
          },
        },
      },
      type: 'paragraph--text',
      id: 'test-root',
    },
  ],
}

// A DruxtEntity that hands its slot the resource without its settings, as a
// query filtered by the display schema does.
const DruxtEntity = {
  props: { type: String, uuid: String },
  render(h) {
    const entity = { type: this.type, id: this.uuid, attributes: {} }
    const { default: slot } = this.$scopedSlots
    return h('div', slot ? slot({ entity }) : this.uuid)
  },
}

const DruxtLayoutParagraph = {
  props: { children: Array, entity: Object },
  render: (h) => h('section'),
}

// Mount the component as it renders once the paragraphs have loaded.
const mountLoaded = async (paragraphs) => {
  const wrapper = mount(DruxtFieldComponent, {
    localVue,
    mocks: { $fetchState: { pending: false } },
    propsData: { schema: {} },
    stubs: { DruxtEntity, DruxtLayoutParagraph },
  })
  await wrapper.setData({ paragraphs })
  return wrapper
}

// Mount the Vue component.
const mountComponent = function () {
  return mount(DruxtFieldComponent, {
    localVue,
    mocks: {
      $fetchState: { pending: true },
      $druxt: {
        axios: { get: jest.fn(() => ({ data: mockData })) },
        settings: { proxy: false },
      },
      $nuxt: { context: {} },
    },
    propsData: {
      schema: {},
      value: { links: { related: { href: '' } } },
    },
  })
}

describe('DruxtFieldLayoutParagraphs', () => {
  test('Default', async () => {
    // Mount the component.
    const wrapper = mountComponent()

    // Simulate the Nuxt fetch hook.
    await wrapper.vm.$options.fetch.call(wrapper.vm)

    // Assert data and props are as expected.
    expect(wrapper.vm.rootParagraphs).toStrictEqual([
      mockData.data[0],
      mockData.data[2],
    ])

    expect(wrapper.vm.isLayout(mockData.data[0])).toBe(true)
    expect(wrapper.vm.getChildren(mockData.data[0])[0]).toBe(mockData.data[1])

    expect(wrapper.vm.isLayout(mockData.data[1])).toBe(false)
    expect(wrapper.vm.isLayout(mockData.data[2])).toBe(false)
  })

  test('Paragraph without settings', async () => {
    // JSON:API sends null where Drupal has no settings stored, and leaves the
    // field out where the resource disables it.
    const wrapper = await mountLoaded([
      { type: 'paragraph--text', id: 'missing', attributes: {} },
      {
        type: 'paragraph--text',
        id: 'null',
        attributes: { behavior_settings: null },
      },
      ...mockData.data,
    ])

    expect(
      wrapper.findAllComponents(DruxtEntity).wrappers.map((o) => o.vm.uuid)
    ).toStrictEqual(['missing', 'null', 'test-layout', 'test-root'])
    expect(
      wrapper.findComponent(DruxtLayoutParagraph).props('children')
    ).toStrictEqual([mockData.data[1]])
  })

  test('Paragraph keys', async () => {
    const wrapper = await mountLoaded(mockData.data)

    expect(
      wrapper
        .findAllComponents(DruxtEntity)
        .wrappers.map((o) => o.vm.$vnode.key)
    ).toStrictEqual(['test-layout', 'test-root'])
  })

  test('Layout settings', async () => {
    // The layout decides the wrapper component, so it can't depend on the
    // fields DruxtEntity asked for.
    const wrapper = await mountLoaded(mockData.data)

    expect(
      wrapper.findComponent(DruxtLayoutParagraph).props('entity')
    ).toStrictEqual(mockData.data[0])
  })
})
