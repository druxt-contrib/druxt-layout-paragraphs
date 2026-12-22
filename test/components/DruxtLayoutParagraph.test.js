import 'regenerator-runtime/runtime'
import { createLocalVue, mount } from '@vue/test-utils'

import DruxtWrapper from 'druxt/dist/components/DruxtWrapper.vue'
import DruxtModuleComponent from '../../src/components/DruxtLayoutParagraph.vue'

// Setup local vue instance.
const localVue = createLocalVue()
localVue.component('DruxtWrapper', DruxtWrapper)

// Mount the Vue component.
const mountComponent = function () {
  return mount(DruxtModuleComponent, {
    localVue,
    mocks: {
      $fetchState: { pending: true },
      $nuxt: {
        context: {},
      },
      $route: { meta: {} },
    },
    props: {
      entity: {
        type: 'paragraph--section',
        attributes: {},
      },
    },
  })
}

describe('DruxtLayoutParagraph', () => {
  test('Default', async () => {
    // Mount the component.
    const wrapper = mountComponent()

    // Simulate the Nuxt fetch hook.
    await wrapper.vm.$options.fetch.call(wrapper.vm)

    // Assert data and props are as expected.
    expect(wrapper.vm.component).toMatchSnapshot()

    // Assert slots.
    const h = jest.fn()
    const slots = wrapper.vm.$options.druxt.slots(h)
    slots.default()
    expect(h).toBeCalledWith('div', [])
  })

  test('Slots', async () => {
    // Mount the component.
    const wrapper = mountComponent()

    // Simulate the Nuxt fetch hook.
    await wrapper.vm.$options.fetch.call(wrapper.vm)

    // Assert data and props are as expected.
    expect(wrapper.vm.component).toMatchSnapshot()

    // Assert slots.
    const h = jest.fn()
    const children = [
      {
        attributes: {
          behavior_settings: {
            layout_paragraphs: {
              region: 'test',
            },
          },
        },
      },
    ]
    const slots = wrapper.vm.$options.druxt.slots.call({ children }, h)
    expect(Object.keys(slots)).toStrictEqual(['test', 'default'])
  })

  test('Language', () => {
    const { slots } = mountComponent().vm.$options.druxt
    const h = jest.fn()
    const children = [
      {
        attributes: {
          behavior_settings: { layout_paragraphs: { region: 'test' } },
        },
        id: 'test-child',
        type: 'paragraph--text',
      },
    ]
    slots.call({ children, lang: 'es', nestedSlots: () => {} }, h).test({})
    expect(h).toBeCalledWith('DruxtEntity', {
      attrs: {},
      props: { langcode: 'es', type: 'paragraph--text', uuid: 'test-child' },
    })
  })

  test('Fetch key', () => {
    const counters = {}
    const getCounter = (key) => (counters[key] = (counters[key] ?? -1) + 1)
    const key = ({
      id = 'a',
      layout = 'one',
      children = ['b:1'],
      langcode,
    }) => {
      const { vm } = mount(DruxtModuleComponent, {
        localVue,
        mocks: {
          $fetchState: { pending: true },
          $nuxt: { context: {} },
          $route: { meta: {} },
        },
        propsData: {
          children: children.map((o) => ({
            attributes: {
              behavior_settings: { layout_paragraphs: { region: 'test' } },
              drupal_internal__revision_id: o.split(':')[1],
            },
            id: o.split(':')[0],
            type: 'paragraph--text',
          })),
          entity: {
            attributes: {
              behavior_settings: { layout_paragraphs: { layout } },
            },
            id,
            type: 'paragraph--section',
          },
          langcode,
        },
        stubs: { DruxtEntity: true },
      })
      return vm.$options.fetchKey.call(vm, getCounter)
    }

    const keys = [
      key({}),
      key({ id: 'c' }),
      key({ layout: 'two' }),
      // The children differ between two revisions of the same layout.
      key({ children: ['b:2'] }),
      key({ children: [] }),
      key({ langcode: 'es' }),
      // The same layout twice on one page.
      key({}),
    ]
    expect(new Set(keys).size).toBe(keys.length)

    // A page that renders one of them first gives it the same key.
    Object.keys(counters).forEach((k) => delete counters[k])
    expect(key({ layout: 'two' })).toBe(keys[2])
  })
})
