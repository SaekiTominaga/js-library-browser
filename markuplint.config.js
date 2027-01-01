// @ts-check

/** @type {import('@markuplint/ml-config').Config} */
export default {
	extends: ['@w0s/markuplint-config'],
	rules: {
		'no-empty-palpable-content': false,
		'no-experimental-features': {
			options: {
				ignoreFeatures: ['input[switch]'],
			},
		},
		'no-nonstandard-features': {
			options: {
				ignoreFeatures: ['input[switch]'],
			},
		},
	},
	childNodeRules: [
		{
			selector: 'template',
			inheritance: true,
			rules: {
				'no-refer-to-non-existent-id': false, // <template> 要素内の <output for> は実在する ID を指定しても誤判定される（v5.11.0）
			},
		},
	],
	overrideMode: 'merge',
	overrides: {
		'packages/button-clipboard/demo/index.html': {
			nodeRules: [
				{
					selector: 'textarea',
					rules: {
						'require-accessible-name': false,
					},
				},
			],
		},
		'packages/form-control-validation/demo/index.html': {
			nodeRules: [
				{
					selector: 'option[label]',
					rules: {
						'permitted-contents': false,
						'require-accessible-name': false,
					},
				},
			],
		},
		'packages/input-switch/demo/index.html': {
			rules: {
				'label-for-references-labelable': false,
			},
		},
	},
};
