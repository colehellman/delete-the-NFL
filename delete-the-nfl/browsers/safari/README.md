# Safari Support

Safari extensions require conversion through Apple's Xcode toolchain using the `safari-web-extension-converter` utility.

## Converting the Extension

Run the following command from the parent directory of the project:

```bash
xcrun safari-web-extension-converter /path/to/delete-the-nfl \
  --project-location ./safari-project
```

This generates an Xcode project wrapping the extension in a native macOS/iOS app container.

## Requirements

- macOS with Xcode installed (available from the Mac App Store)
- Xcode Command Line Tools: `xcode-select --install`

## Safari MV3 Support

Safari 16+ (macOS Ventura / iOS 16) supports Manifest V3. Key notes:

- `service_worker` in the `background` field is supported in Safari 15.4+
- `host_permissions` is supported; use `<all_urls>` as in the main manifest
- The `browser_specific_settings` key is ignored by Safari (no changes needed)
- Declarative Net Request (`declarativeNetRequest`) is supported in Safari 16+

## Known Limitations

- Safari requires extensions to be distributed through the App Store or signed with an Apple Developer certificate for use outside of developer mode
- To enable unsigned extensions during development: open Safari > Settings > Advanced > enable "Show features for web developers", then Safari > Develop > Allow Unsigned Extensions
- Background service workers have stricter lifetime limits in Safari compared to Chrome; the extension should handle cases where the background context is terminated

## Distribution

To publish on the Safari Extensions gallery (Mac App Store), wrap the converted Xcode project in a macOS app and submit through App Store Connect.
