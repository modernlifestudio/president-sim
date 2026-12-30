# Sets manual App Store signing on the Release configuration of the app target,
# for the GitHub Actions build. Not used by local builds.
require 'xcodeproj'
proj = Xcodeproj::Project.open(File.join(__dir__, '..', 'ios', 'PresidentSim.xcodeproj'))
profiles = {
  'PresidentSim' => 'GHA President Sim AppStore GameCenter',
  'PresidentSimStickers' => 'GHA President Sim In-App Stickers AppStore',
  'PresidentSimLiveActivity' => 'GHA President Sim Live Activity AppStore',
}
profiles.each do |name, profile|
  t = proj.targets.find { |x| x.name == name } or abort("target #{name} missing")
  c = t.build_configurations.find { |x| x.name == 'Release' } or abort("#{name} Release missing")
  s = c.build_settings
  s.keys.grep(/\ACODE_SIGN_IDENTITY/).each { |k| s.delete(k) }
  s.keys.grep(/\APROVISIONING_PROFILE/).each { |k| s.delete(k) }
  s['CODE_SIGN_STYLE'] = 'Manual'
  s['DEVELOPMENT_TEAM'] = 'S9T6GF59C6'
  s['CODE_SIGN_IDENTITY'] = 'Apple Distribution'
  s['PROVISIONING_PROFILE_SPECIFIER'] = profile
  puts "#{name}: Release -> manual, #{profile}"
end
proj.save
