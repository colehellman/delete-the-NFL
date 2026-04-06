# Edge Support

Microsoft Edge is Chromium-based and fully compatible with the Chrome manifest. No manifest modifications are needed.

## Loading the Extension (Developer Mode)

1. Open Edge and navigate to `edge://extensions`
2. Enable "Developer mode" (toggle in the lower-left sidebar)
3. Click "Load unpacked"
4. Select the `delete-the-nfl/` directory
5. The extension will appear in your toolbar

## Publishing to the Edge Add-ons Store

1. Create a developer account at [Microsoft Partner Center](https://partner.microsoft.com/dashboard/microsoftedge/overview)
2. Package the extension as a `.zip` of the `delete-the-nfl/` directory
3. Submit via the Edge Add-ons dashboard

## Notes

- The same `manifest.json` used for Chrome works for Edge without modification
- Edge supports all Manifest V3 APIs used by this extension
- Extensions published to the Chrome Web Store can also be installed in Edge by users via the "Allow extensions from other stores" setting
