Pod::Spec.new do |s|
  s.name           = 'ElectionLiveActivity'
  s.version        = '1.0.0'
  s.summary        = 'Election Night Live Activity bridge (ActivityKit) for President Sim'
  s.description    = s.summary
  s.author         = 'Modern Life Studio'
  s.homepage       = 'https://presidentsim.com'
  s.license        = { :type => 'MIT' }
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true
  s.weak_frameworks = 'ActivityKit'
  s.dependency 'ExpoModulesCore'
  s.source_files   = '**/*.{h,m,swift}'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES', 'SWIFT_COMPILATION_MODE' => 'wholemodule' }
end
