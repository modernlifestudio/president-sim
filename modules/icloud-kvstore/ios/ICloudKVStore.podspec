Pod::Spec.new do |s|
  s.name           = 'ICloudKVStore'
  s.version        = '1.0.0'
  s.summary        = 'iCloud key-value storage bridge for President Sim saves and achievements'
  s.description    = s.summary
  s.author         = 'Modern Life Studio'
  s.homepage       = 'https://modernlife.studio'
  s.license        = { :type => 'MIT' }
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files   = '**/*.{h,m,swift}'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES', 'SWIFT_COMPILATION_MODE' => 'wholemodule' }
end
